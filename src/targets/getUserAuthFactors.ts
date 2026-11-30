import type {
  AuthFactorType,
  GetUserAuthFactorsRequest,
  GetUserAuthFactorsResponse,
} from "@aws-sdk/client-cognito-identity-provider";
import jwt from "jsonwebtoken";
import { InvalidParameterError, UserNotFoundError } from "../errors";
import type { Services } from "../services";
import type { Token } from "../services/tokenGenerator";
import type { Target } from "./Target";

export type GetUserAuthFactorsTarget = Target<
  GetUserAuthFactorsRequest,
  GetUserAuthFactorsResponse
>;

type GetUserAuthFactorsServices = Pick<Services, "cognito">;

export const GetUserAuthFactors =
  ({ cognito }: GetUserAuthFactorsServices): GetUserAuthFactorsTarget =>
  async (ctx, req) => {
    const decodedToken = jwt.decode(req.AccessToken) as Token | null;
    if (!decodedToken) {
      throw new InvalidParameterError();
    }

    const userPool = await cognito.getUserPoolForClientId(
      ctx,
      decodedToken.client_id,
    );
    const user = await userPool.getUserByUsername(ctx, decodedToken.sub);
    if (!user) {
      throw new UserNotFoundError();
    }

    const factors: AuthFactorType[] = ["PASSWORD"];
    if (user.UserMFASettingList) {
      for (const mfa of user.UserMFASettingList) {
        if (mfa === "SMS_MFA") factors.push("SMS_OTP");
        if (mfa === "SOFTWARE_TOKEN_MFA") factors.push("SOFTWARE_TOKEN");
      }
    }
    if (user._webauthnCredentials?.length) {
      factors.push("WEB_AUTHN");
    }

    return {
      Username: user.Username,
      PreferredMfaSetting: user.PreferredMfaSetting,
      UserMFASettingList: user.UserMFASettingList,
      ConfiguredUserAuthFactors: factors,
    };
  };
