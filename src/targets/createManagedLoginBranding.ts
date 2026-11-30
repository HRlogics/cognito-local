import { randomUUID } from "node:crypto";
import type {
  CreateManagedLoginBrandingRequest,
  CreateManagedLoginBrandingResponse,
} from "@aws-sdk/client-cognito-identity-provider";
import type { Services } from "../services";
import type { Target } from "./Target";

export type CreateManagedLoginBrandingTarget = Target<
  CreateManagedLoginBrandingRequest,
  CreateManagedLoginBrandingResponse
>;

export const CreateManagedLoginBranding =
  ({
    cognito,
    clock,
  }: Pick<Services, "cognito" | "clock">): CreateManagedLoginBrandingTarget =>
  async (ctx, req) => {
    const userPool = await cognito.getUserPool(ctx, req.UserPoolId);
    const now = clock.get();

    const branding = {
      ManagedLoginBrandingId: randomUUID(),
      UserPoolId: req.UserPoolId,
      ClientId: req.ClientId,
      UseCognitoProvidedValues: req.UseCognitoProvidedValues,
      Settings: req.Settings,
      Assets: req.Assets,
      CreationDate: now,
      LastModifiedDate: now,
    };

    const existing = userPool.options._managedLoginBranding ?? [];
    existing.push(branding);

    await userPool.updateOptions(ctx, {
      ...userPool.options,
      _managedLoginBranding: existing,
    });

    return { ManagedLoginBranding: branding };
  };
