import type {
  GetLogDeliveryConfigurationRequest,
  GetLogDeliveryConfigurationResponse,
} from "@aws-sdk/client-cognito-identity-provider";
import type { Services } from "../services";
import type { Target } from "./Target";

export type GetLogDeliveryConfigurationTarget = Target<
  GetLogDeliveryConfigurationRequest,
  GetLogDeliveryConfigurationResponse
>;

export const GetLogDeliveryConfiguration =
  ({ cognito }: Pick<Services, "cognito">): GetLogDeliveryConfigurationTarget =>
  async (ctx, req) => {
    const userPool = await cognito.getUserPool(ctx, req.UserPoolId);
    const config = userPool.options._logDeliveryConfiguration ?? {
      UserPoolId: req.UserPoolId,
      LogConfigurations: [],
    };

    return { LogDeliveryConfiguration: config };
  };
