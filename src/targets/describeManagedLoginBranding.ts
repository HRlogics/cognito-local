import type {
  DescribeManagedLoginBrandingRequest,
  DescribeManagedLoginBrandingResponse,
} from "@aws-sdk/client-cognito-identity-provider";
import { ResourceNotFoundError } from "../errors";
import type { Services } from "../services";
import type { Target } from "./Target";

export type DescribeManagedLoginBrandingTarget = Target<
  DescribeManagedLoginBrandingRequest,
  DescribeManagedLoginBrandingResponse
>;

export const DescribeManagedLoginBranding =
  ({
    cognito,
  }: Pick<Services, "cognito">): DescribeManagedLoginBrandingTarget =>
  async (ctx, req) => {
    const userPool = await cognito.getUserPool(ctx, req.UserPoolId);
    const items = userPool.options._managedLoginBranding ?? [];
    const branding = items.find(
      (b) => b.ManagedLoginBrandingId === req.ManagedLoginBrandingId,
    );
    if (!branding) {
      throw new ResourceNotFoundError("Managed login branding not found");
    }
    return { ManagedLoginBranding: branding };
  };
