import type {
  UpdateTermsRequest,
  UpdateTermsResponse,
} from "@aws-sdk/client-cognito-identity-provider";
import { ResourceNotFoundError } from "../errors";
import type { Services } from "../services";
import type { Target } from "./Target";

export type UpdateTermsTarget = Target<UpdateTermsRequest, UpdateTermsResponse>;

export const UpdateTerms =
  ({
    cognito,
    clock,
  }: Pick<Services, "cognito" | "clock">): UpdateTermsTarget =>
  async (ctx, req) => {
    const userPool = await cognito.getUserPool(ctx, req.UserPoolId);
    const items = userPool.options._terms ?? [];
    const idx = items.findIndex((t) => t.TermsId === req.TermsId);
    if (idx < 0) {
      throw new ResourceNotFoundError("Terms not found");
    }

    items[idx] = {
      ...items[idx],
      TermsName: req.TermsName ?? items[idx].TermsName,
      TermsSource: req.TermsSource ?? items[idx].TermsSource,
      Enforcement: req.Enforcement ?? items[idx].Enforcement,
      Links: req.Links ?? items[idx].Links,
      LastModifiedDate: clock.get(),
    };

    await userPool.updateOptions(ctx, {
      ...userPool.options,
      _terms: items,
    });

    return { Terms: items[idx] };
  };
