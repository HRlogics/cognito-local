import type {
  LogConfigurationType,
  LogDeliveryConfigurationType,
} from "@aws-sdk/client-cognito-identity-provider";
import type { Services } from "../services";
import type { Target } from "./Target";

interface SetLogDeliveryConfigurationRequest {
  UserPoolId: string;
  LogConfigurations?: LogConfigurationType[];
}
interface SetLogDeliveryConfigurationResponse {
  LogDeliveryConfiguration?: LogDeliveryConfigurationType;
}

export type SetLogDeliveryConfigurationTarget = Target<
  SetLogDeliveryConfigurationRequest,
  SetLogDeliveryConfigurationResponse
>;

export const SetLogDeliveryConfiguration =
  ({ cognito }: Pick<Services, "cognito">): SetLogDeliveryConfigurationTarget =>
  async (ctx, req) => {
    const userPool = await cognito.getUserPool(ctx, req.UserPoolId);

    const config = {
      UserPoolId: req.UserPoolId,
      LogConfigurations: req.LogConfigurations ?? [],
    };

    await userPool.updateOptions(ctx, {
      ...userPool.options,
      _logDeliveryConfiguration: config,
    });

    return { LogDeliveryConfiguration: config };
  };
