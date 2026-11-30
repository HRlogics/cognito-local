import type {
  DeleteUserPoolClientSecretRequest,
  DeleteUserPoolClientSecretResponse,
} from "@aws-sdk/client-cognito-identity-provider";
import { InvalidParameterError, ResourceNotFoundError } from "../errors";
import type { Services } from "../services";
import { clientSecrets, withClientSecrets } from "../services/appClient";
import type { Target } from "./Target";

export type DeleteUserPoolClientSecretTarget = Target<
  DeleteUserPoolClientSecretRequest,
  DeleteUserPoolClientSecretResponse
>;

export const DeleteUserPoolClientSecret =
  ({ cognito }: Pick<Services, "cognito">): DeleteUserPoolClientSecretTarget =>
  async (ctx, req) => {
    const userPool = await cognito.getUserPool(ctx, req.UserPoolId);
    const appClient = await cognito.getAppClient(ctx, req.ClientId);
    if (!appClient) {
      throw new ResourceNotFoundError("App client not found");
    }

    const secrets = clientSecrets(appClient);
    const remaining = secrets.filter(
      (s) => s.ClientSecretId !== req.ClientSecretId,
    );
    if (remaining.length === secrets.length) {
      throw new ResourceNotFoundError("Client secret not found");
    }
    if (!remaining.length) {
      throw new InvalidParameterError(
        "You cannot delete the last remaining secret for an app client.",
      );
    }

    await userPool.saveAppClient(ctx, withClientSecrets(appClient, remaining));

    return {};
  };
