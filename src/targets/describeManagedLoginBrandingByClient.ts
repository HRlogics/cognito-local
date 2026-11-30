import type {
  DescribeManagedLoginBrandingByClientRequest,
  DescribeManagedLoginBrandingByClientResponse,
} from "@aws-sdk/client-cognito-identity-provider";
import { ResourceNotFoundError } from "../errors";
import type { Services } from "../services";
import type { Target } from "./Target";

export type DescribeManagedLoginBrandingByClientTarget = Target<
  DescribeManagedLoginBrandingByClientRequest,
  DescribeManagedLoginBrandingByClientResponse
>;

export const DescribeManagedLoginBrandingByClient =
  ({
    cognito,
  }: Pick<Services, "cognito">): DescribeManagedLoginBrandingByClientTarget =>
  async (ctx, req) => {
    const userPool = await cognito.getUserPool(ctx, req.UserPoolId);
    const items = userPool.options._managedLoginBranding ?? [];
    const branding = items.find((b) => b.ClientId === req.ClientId);
    if (!branding) {
      throw new ResourceNotFoundError("Managed login branding not found");
    }
    return { ManagedLoginBranding: branding };
  };
