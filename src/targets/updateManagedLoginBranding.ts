import type {
  UpdateManagedLoginBrandingRequest,
  UpdateManagedLoginBrandingResponse,
} from "@aws-sdk/client-cognito-identity-provider";
import { InvalidParameterError, ResourceNotFoundError } from "../errors";
import type { Services } from "../services";
import type { Target } from "./Target";

export type UpdateManagedLoginBrandingTarget = Target<
  UpdateManagedLoginBrandingRequest,
  UpdateManagedLoginBrandingResponse
>;

export const UpdateManagedLoginBranding =
  ({
    cognito,
    clock,
  }: Pick<Services, "cognito" | "clock">): UpdateManagedLoginBrandingTarget =>
  async (ctx, req) => {
    // both are optional in the API model, but a style can't be found without them
    if (!req.UserPoolId || !req.ManagedLoginBrandingId) {
      throw new InvalidParameterError(
        "UserPoolId and ManagedLoginBrandingId are required",
      );
    }
    const userPool = await cognito.getUserPool(ctx, req.UserPoolId);
    const items = userPool.options._managedLoginBranding ?? [];
    const idx = items.findIndex(
      (b) => b.ManagedLoginBrandingId === req.ManagedLoginBrandingId,
    );
    if (idx < 0) {
      throw new ResourceNotFoundError("Managed login branding not found");
    }

    items[idx] = {
      ...items[idx],
      UseCognitoProvidedValues:
        req.UseCognitoProvidedValues ?? items[idx].UseCognitoProvidedValues,
      Settings: req.Settings ?? items[idx].Settings,
      Assets: req.Assets ?? items[idx].Assets,
      LastModifiedDate: clock.get(),
    };

    await userPool.updateOptions(ctx, {
      ...userPool.options,
      _managedLoginBranding: items,
    });

    return { ManagedLoginBranding: items[idx] };
  };
