import { randomUUID } from "node:crypto";
import type { TimeUnitsType } from "@aws-sdk/client-cognito-identity-provider";
import type { StringMap } from "aws-lambda/trigger/cognito-user-pool-trigger/_common";
import type { GroupOverrideDetails } from "aws-lambda/trigger/cognito-user-pool-trigger/pre-token-generation";
import jwt, { type SignOptions } from "jsonwebtoken";
import type { StringValue, UnitAnyCase } from "ms";
import PrivateKey from "../keys/cognitoLocal.private.json";
import type { AppClient } from "./appClient";
import type { Clock } from "./clock";
import type { Context } from "./context";
import type { Triggers } from "./triggers";
import {
  attributesToRecord,
  attributeValue,
  customAttributes,
  idTokenStandardAttributes,
  type User,
} from "./userPoolService";

export interface TokenConfig {
  IssuerDomain?: string;
}

export interface Token {
  client_id: string;
  iss: string;
  sub: string;
  token_use: string;
  username: string;
  event_id: string;
  scope: string;
  auth_time: Date;
  iat: number;
  jti: string;
}

interface TokenOverrides {
  claimsToAddOrOverride?: StringMap | undefined;
  claimsToSuppress?: string[] | undefined;
  groupOverrideDetails?: GroupOverrideDetails | undefined;
}

const RESERVED_CLAIMS = [
  "acr",
  "amr",
  "aud",
  "at_hash",
  "auth_time",
  "azp",
  "cognito:username",
  "exp",
  "iat",
  "identities",
  "iss",
  "jti",
  "nbf",
  "nonce",
  "origin_jti",
  "sub",
  "token_use",
];

type RawToken = Record<
  string,
  string | number | boolean | undefined | readonly string[]
>;

const applyTokenOverrides = (
  token: RawToken,
  overrides: TokenOverrides,
): RawToken => {
  // TODO: support group overrides

  const claimsToSuppress = (overrides?.claimsToSuppress ?? []).filter(
    (claim) => !RESERVED_CLAIMS.includes(claim),
  );

  const claimsToOverride = Object.entries(
    overrides?.claimsToAddOrOverride ?? [],
  ).filter(([claim]) => !RESERVED_CLAIMS.includes(claim));

  return Object.fromEntries(
    [...Object.entries(token), ...claimsToOverride].filter(
      ([claim]) => !claimsToSuppress.includes(claim),
    ),
  );
};

export interface Tokens {
  readonly AccessToken: string;
  readonly IdToken: string;
  readonly RefreshToken: string;
  readonly ExpiresIn: number;
}

export interface TokenGenerator {
  generate(
    ctx: Context,
    user: User,
    userGroups: readonly string[],
    userPoolClient: AppClient,
    clientMetadata: Record<string, string> | undefined,
    source:
      | "AuthenticateDevice"
      | "Authentication"
      | "HostedAuth"
      | "NewPasswordChallenge"
      | "RefreshTokens",
  ): Promise<Tokens>;
}

function assertUnitAnyCase(unit: string): asserts unit is UnitAnyCase {
  if (!["seconds", "minutes", "hours", "days"].includes(unit)) {
    throw new Error(`Invalid unit: ${unit}`);
  }
}

const formatExpiration = (
  duration: number | undefined,
  unit: TimeUnitsType,
  fallback: StringValue,
): StringValue => {
  if (duration === undefined) {
    return fallback;
  }

  assertUnitAnyCase(unit);

  return `${duration}${unit}`;
};

type LongTimeUnit = "seconds" | "minutes" | "hours" | "days";

const UNIT_SECONDS: Record<LongTimeUnit, number> = {
  seconds: 1,
  minutes: 60,
  hours: 3600,
  days: 86400,
};

const isLongTimeUnit = (unit: string): unit is LongTimeUnit =>
  unit in UNIT_SECONDS;

const expiresInSeconds = (
  duration: number | undefined,
  unit: TimeUnitsType,
  fallback: number,
): number => {
  if (duration === undefined) {
    return fallback;
  }

  if (!isLongTimeUnit(unit)) {
    throw new Error(`Invalid unit: ${unit}`);
  }

  return duration * UNIT_SECONDS[unit];
};

export class JwtTokenGenerator implements TokenGenerator {
  private readonly clock: Clock;
  private readonly triggers: Triggers;
  private readonly tokenConfig: TokenConfig;

  public constructor(
    clock: Clock,
    triggers: Triggers,
    tokenConfig: TokenConfig,
  ) {
    this.clock = clock;
    this.triggers = triggers;
    this.tokenConfig = tokenConfig;
  }

  public async generate(
    ctx: Context,
    user: User,
    userGroups: readonly string[],
    userPoolClient: AppClient,
    clientMetadata: Record<string, string> | undefined,
    source:
      | "AuthenticateDevice"
      | "Authentication"
      | "HostedAuth"
      | "NewPasswordChallenge"
      | "RefreshTokens",
  ): Promise<Tokens> {
    const eventId = randomUUID();
    const authTime = Math.floor(this.clock.get().getTime() / 1000);
    const sub = attributeValue("sub", user.Attributes);

    let accessToken: RawToken = {
      auth_time: authTime,
      client_id: userPoolClient.ClientId,
      event_id: eventId,
      iat: authTime,
      jti: randomUUID(),
      scope: "aws.cognito.signin.user.admin", // TODO: scopes
      sub,
      token_use: "access",
      username: user.Username,
    };
    let idToken: RawToken = {
      "cognito:username": user.Username,
      auth_time: authTime,
      // Cognito emits email and email_verified only for users that have an email; attribute
      // values are strings, and Boolean("false") is true
      ...(attributeValue("email", user.Attributes) && {
        email: attributeValue("email", user.Attributes),
        email_verified:
          attributeValue("email_verified", user.Attributes) === "true",
      }),
      event_id: eventId,
      iat: authTime,
      jti: randomUUID(),
      sub,
      token_use: "id",
      ...attributesToRecord(idTokenStandardAttributes(user.Attributes)),
      ...(attributeValue("phone_number", user.Attributes) && {
        phone_number_verified:
          attributeValue("phone_number_verified", user.Attributes) === "true",
      }),
      ...attributesToRecord(customAttributes(user.Attributes)),
    };

    if (userGroups.length) {
      accessToken["cognito:groups"] = userGroups;
      idToken["cognito:groups"] = userGroups;
    }

    if (this.triggers.enabled("PreTokenGeneration")) {
      const result = await this.triggers.preTokenGeneration(ctx, {
        clientId: userPoolClient.ClientId,
        clientMetadata,
        source,
        userAttributes: user.Attributes,
        username: user.Username,
        groupConfiguration: {
          groupsToOverride: [...userGroups],
          // group IAM roles aren't modelled, so there is nothing to report
          iamRolesToOverride: [],
          preferredRole: undefined,
        },
        userPoolId: userPoolClient.UserPoolId,
      });

      idToken = applyTokenOverrides(idToken, result.claimsOverrideDetails);

      // V2: claimsAndScopeOverrideDetails.accessTokenGeneration applies to access token
      const v2 = (result as any).claimsAndScopeOverrideDetails;
      if (v2?.accessTokenGeneration) {
        accessToken = applyTokenOverrides(accessToken, v2.accessTokenGeneration);
      }
      if (v2?.idTokenGeneration) {
        idToken = applyTokenOverrides(idToken, v2.idTokenGeneration);
      }
    }

    const issuer = `${this.tokenConfig.IssuerDomain}/${userPoolClient.UserPoolId}`;

    // one value for both, so the advertised ExpiresIn always equals the JWT's exp
    const accessTokenTtl = expiresInSeconds(
      userPoolClient.AccessTokenValidity,
      userPoolClient.TokenValidityUnits?.AccessToken ?? "hours",
      24 * 60 * 60,
    );

    return {
      ExpiresIn: accessTokenTtl,
      AccessToken: jwt.sign(accessToken, PrivateKey.pem, {
        algorithm: "RS256",
        issuer,
        expiresIn: accessTokenTtl,
        keyid: "CognitoLocal",
      } satisfies SignOptions),
      IdToken: jwt.sign(idToken, PrivateKey.pem, {
        algorithm: "RS256",
        issuer,
        expiresIn: formatExpiration(
          userPoolClient.IdTokenValidity,
          userPoolClient.TokenValidityUnits?.IdToken ?? "hours",
          "24h",
        ),
        audience: userPoolClient.ClientId,
        keyid: "CognitoLocal",
      } satisfies SignOptions),
      // this content is for debugging purposes only
      // in reality token payload is encrypted and uses different algorithm
      RefreshToken: jwt.sign(
        {
          "cognito:username": user.Username,
          email: attributeValue("email", user.Attributes),
          iat: authTime,
          jti: randomUUID(),
        },
        PrivateKey.pem,
        {
          algorithm: "RS256",
          issuer,
          expiresIn: formatExpiration(
            userPoolClient.RefreshTokenValidity,
            userPoolClient.TokenValidityUnits?.RefreshToken ?? "days",
            "7d",
          ),
        } satisfies SignOptions,
      ),
    };
  }
}
