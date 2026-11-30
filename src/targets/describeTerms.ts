import type {
  DescribeTermsRequest,
  DescribeTermsResponse,
} from "@aws-sdk/client-cognito-identity-provider";
import { ResourceNotFoundError } from "../errors";
import type { Services } from "../services";
import type { Target } from "./Target";

export type DescribeTermsTarget = Target<
  DescribeTermsRequest,
  DescribeTermsResponse
>;

export const DescribeTerms =
  ({ cognito }: Pick<Services, "cognito">): DescribeTermsTarget =>
  async (ctx, req) => {
    const userPool = await cognito.getUserPool(ctx, req.UserPoolId);
    const items = userPool.options._terms ?? [];
    const terms = items.find((t) => t.TermsId === req.TermsId);
    if (!terms) {
      throw new ResourceNotFoundError("Terms not found");
    }
    return { Terms: terms };
  };
