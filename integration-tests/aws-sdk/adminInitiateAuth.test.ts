import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { UUID } from "../../src/__tests__/patterns";
import { attributeValue } from "../../src/services/userPoolService";
import { withCognitoSdk } from "./setup";

describe(
  "CognitoIdentityServiceProvider.adminInitiateAuth",
  withCognitoSdk((Cognito) => {
    it("throws for missing user", async () => {
      const client = Cognito();

      const pool = await client.createUserPool({
        PoolName: "test",
      });
      const userPoolId = pool.UserPool?.Id!;

      const upc = await client.createUserPoolClient({
        UserPoolId: userPoolId,
        ClientName: "test",
      });

      await expect(
        client.adminInitiateAuth({
          UserPoolId: userPoolId,
          ClientId: upc.UserPoolClient?.ClientId!,
          AuthFlow: "ADMIN_USER_PASSWORD_AUTH",
          AuthParameters: {
            USERNAME: "example@example.com",
            PASSWORD: "def",
          },
        }),
      ).rejects.toMatchObject({
        name: "UserNotFoundException",
        message: "User does not exist.",
      });
    });

    it("handles users with UNCONFIRMED status", async () => {
      const client = Cognito();

      const pool = await client.createUserPool({
        PoolName: "test",
      });
      const userPoolId = pool.UserPool?.Id!;

      const upc = await client.createUserPoolClient({
        UserPoolId: userPoolId,
        ClientName: "test",
      });

      await client.signUp({
        ClientId: upc.UserPoolClient?.ClientId!,
        Password: "def",
        UserAttributes: [{ Name: "email", Value: "example@example.com" }],
        Username: "abc",
      });

      await expect(
        client.adminInitiateAuth({
          UserPoolId: userPoolId,
          ClientId: upc.UserPoolClient?.ClientId!,
          AuthFlow: "ADMIN_USER_PASSWORD_AUTH",
          AuthParameters: {
            USERNAME: "abc",
            PASSWORD: "def",
          },
        }),
      ).rejects.toMatchObject({
        name: "UserNotConfirmedException",
        message: "User is not confirmed.",
      });
    });

    it("completes NEW_PASSWORD_REQUIRED with a working refresh token and the new password", async () => {
      const client = Cognito();
      const userPoolId = (await client.createUserPool({ PoolName: "test" }))
        .UserPool?.Id!;
      const clientId = (
        await client.createUserPoolClient({
          UserPoolId: userPoolId,
          ClientName: "test",
        })
      ).UserPoolClient?.ClientId!;
      await client.adminCreateUser({
        MessageAction: "SUPPRESS",
        TemporaryPassword: "temp",
        Username: "abc",
        UserPoolId: userPoolId,
      });

      const challenge = await client.adminInitiateAuth({
        AuthFlow: "ADMIN_USER_PASSWORD_AUTH",
        AuthParameters: { USERNAME: "abc", PASSWORD: "temp" },
        ClientId: clientId,
        UserPoolId: userPoolId,
      });
      expect(challenge.ChallengeName).toEqual("NEW_PASSWORD_REQUIRED");

      const done = await client.adminRespondToAuthChallenge({
        ChallengeName: "NEW_PASSWORD_REQUIRED",
        ChallengeResponses: { USERNAME: "abc", NEW_PASSWORD: "new-pass" },
        ClientId: clientId,
        Session: challenge.Session,
        UserPoolId: userPoolId,
      });

      const refreshed = await client.adminInitiateAuth({
        AuthFlow: "REFRESH_TOKEN_AUTH",
        AuthParameters: {
          REFRESH_TOKEN: done.AuthenticationResult?.RefreshToken!,
        },
        ClientId: clientId,
        UserPoolId: userPoolId,
      });
      expect(refreshed.AuthenticationResult?.AccessToken).toEqual(
        expect.any(String),
      );

      const again = await client.adminInitiateAuth({
        AuthFlow: "ADMIN_USER_PASSWORD_AUTH",
        AuthParameters: { USERNAME: "abc", PASSWORD: "new-pass" },
        ClientId: clientId,
        UserPoolId: userPoolId,
      });
      expect(again.AuthenticationResult?.AccessToken).toEqual(
        expect.any(String),
      );
    });

    it("can authenticate users with ADMIN_USER_PASSWORD_AUTH auth flow", async () => {
      const client = Cognito();

      const pool = await client.createUserPool({
        PoolName: "test",
      });
      const userPoolId = pool.UserPool?.Id!;

      const upc = await client.createUserPoolClient({
        UserPoolId: userPoolId,
        ClientName: "test",
      });

      const createUserResponse = await client.adminCreateUser({
        DesiredDeliveryMediums: ["EMAIL"],
        TemporaryPassword: "def",
        UserAttributes: [
          { Name: "email", Value: "example@example.com" },
          { Name: "email_verified", Value: "true" },
        ],
        Username: "abc",
        UserPoolId: userPoolId,
      });
      await client.adminSetUserPassword({
        Password: "def",
        Permanent: true,
        Username: "abc",
        UserPoolId: userPoolId,
      });
      const userSub = attributeValue(
        "sub",
        createUserResponse.User?.Attributes,
      );

      const response = await client.adminInitiateAuth({
        UserPoolId: userPoolId,
        ClientId: upc.UserPoolClient?.ClientId!,
        AuthFlow: "ADMIN_USER_PASSWORD_AUTH",
        AuthParameters: {
          USERNAME: "abc",
          PASSWORD: "def",
        },
      });

      expect(
        jwt.decode(response.AuthenticationResult?.AccessToken as string),
      ).toEqual({
        auth_time: expect.any(Number),
        client_id: upc.UserPoolClient?.ClientId,
        event_id: expect.stringMatching(UUID),
        exp: expect.any(Number),
        iat: expect.any(Number),
        iss: `http://localhost:9229/${userPoolId}`,
        jti: expect.stringMatching(UUID),
        scope: "aws.cognito.signin.user.admin",
        sub: userSub,
        token_use: "access",
        username: "abc",
      });

      expect(
        jwt.decode(response.AuthenticationResult?.IdToken as string),
      ).toEqual({
        "cognito:username": "abc",
        aud: upc.UserPoolClient?.ClientId,
        auth_time: expect.any(Number),
        email: "example@example.com",
        email_verified: true,
        event_id: expect.stringMatching(UUID),
        exp: expect.any(Number),
        iat: expect.any(Number),
        iss: `http://localhost:9229/${userPoolId}`,
        jti: expect.stringMatching(UUID),
        sub: userSub,
        token_use: "id",
      });

      expect(
        jwt.decode(response.AuthenticationResult?.RefreshToken as string),
      ).toEqual({
        "cognito:username": "abc",
        email: "example@example.com",
        exp: expect.any(Number),
        iat: expect.any(Number),
        iss: `http://localhost:9229/${userPoolId}`,
        jti: expect.stringMatching(UUID),
      });
    });

    it("can authenticate users with REFRESH_TOKEN_AUTH auth flow", async () => {
      const client = Cognito();

      const pool = await client.createUserPool({
        PoolName: "test",
      });
      const userPoolId = pool.UserPool?.Id!;

      const upc = await client.createUserPoolClient({
        UserPoolId: userPoolId,
        ClientName: "test",
      });

      const createUserResponse = await client.adminCreateUser({
        DesiredDeliveryMediums: ["EMAIL"],
        TemporaryPassword: "def",
        UserAttributes: [
          { Name: "email", Value: "example@example.com" },
          { Name: "email_verified", Value: "true" },
        ],
        Username: "abc",
        UserPoolId: userPoolId,
      });
      await client.adminSetUserPassword({
        Password: "def",
        Permanent: true,
        Username: "abc",
        UserPoolId: userPoolId,
      });
      const userSub = attributeValue(
        "sub",
        createUserResponse.User?.Attributes,
      );

      const initialLoginResponse = await client.adminInitiateAuth({
        UserPoolId: userPoolId,
        ClientId: upc.UserPoolClient?.ClientId!,
        AuthFlow: "ADMIN_USER_PASSWORD_AUTH",
        AuthParameters: {
          USERNAME: "abc",
          PASSWORD: "def",
        },
      });

      const refreshTokenLoginResponse = await client.adminInitiateAuth({
        UserPoolId: userPoolId,
        ClientId: upc.UserPoolClient?.ClientId!,
        AuthFlow: "REFRESH_TOKEN_AUTH",
        AuthParameters: {
          REFRESH_TOKEN: initialLoginResponse.AuthenticationResult
            ?.RefreshToken as string,
        },
      });

      expect(
        jwt.decode(
          refreshTokenLoginResponse.AuthenticationResult?.AccessToken as string,
        ),
      ).toEqual({
        auth_time: expect.any(Number),
        client_id: upc.UserPoolClient?.ClientId,
        event_id: expect.stringMatching(UUID),
        exp: expect.any(Number),
        iat: expect.any(Number),
        iss: `http://localhost:9229/${userPoolId}`,
        jti: expect.stringMatching(UUID),
        scope: "aws.cognito.signin.user.admin",
        sub: userSub,
        token_use: "access",
        username: "abc",
      });

      expect(
        jwt.decode(
          refreshTokenLoginResponse.AuthenticationResult?.IdToken as string,
        ),
      ).toEqual({
        "cognito:username": "abc",
        aud: upc.UserPoolClient?.ClientId,
        auth_time: expect.any(Number),
        email: "example@example.com",
        email_verified: true,
        event_id: expect.stringMatching(UUID),
        exp: expect.any(Number),
        iat: expect.any(Number),
        iss: `http://localhost:9229/${userPoolId}`,
        jti: expect.stringMatching(UUID),
        sub: userSub,
        token_use: "id",
      });

      expect(
        refreshTokenLoginResponse.AuthenticationResult?.RefreshToken,
      ).not.toBeDefined();
    });
  }),
);
