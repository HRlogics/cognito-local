import * as crypto from "node:crypto";
import type {
  AddUserPoolClientSecretRequest,
  AddUserPoolClientSecretResponse,
} from "@aws-sdk/client-cognito-identity-provider";
import {
  InvalidParameterError,
  LimitExceededError,
  ResourceNotFoundError,
} from "../errors";
import type { Services } from "../services";
import {
  clientSecretId,
  clientSecrets,
  withClientSecrets,
} from "../services/appClient";
import type { Target } from "./Target";

export type AddUserPoolClientSecretTarget = Target<
  AddUserPoolClientSecretRequest,
  AddUserPoolClientSecretResponse
>;

export const AddUserPoolClientSecret =
  ({
    clock,
    cognito,
  }: Pick<Services, "clock" | "cognito">): AddUserPoolClientSecretTarget =>
  async (ctx, req) => {
    const userPool = await cognito.getUserPool(ctx, req.UserPoolId);
    const appClient = await cognito.getAppClient(ctx, req.ClientId);
    if (!appClient) {
      throw new ResourceNotFoundError("App client not found");
    }

    const secrets = clientSecrets(appClient);
    if (!secrets.length) {
      throw new InvalidParameterError(
        "Client secrets can only be added to a confidential app client.",
      );
    }
    if (secrets.length >= 2) {
      throw new LimitExceededError(
        "An app client can have at most 2 client secrets.",
      );
    }

    const now = clock.get();
    const secret = {
      ClientSecretId: clientSecretId(appClient, now),
      ClientSecretValue:
        req.ClientSecret ?? crypto.randomBytes(32).toString("base64"),
      ClientSecretCreateDate: now,
    };

    await userPool.saveAppClient(
      ctx,
      withClientSecrets(appClient, [...secrets, secret]),
    );

    // AWS returns the value only for a secret it generated
    const { ClientSecretValue, ...descriptor } = secret;
    return {
      ClientSecretDescriptor: req.ClientSecret ? descriptor : secret,
    };
  };
