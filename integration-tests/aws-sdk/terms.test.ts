import { describe, expect, it } from "vitest";
import { withCognitoSdk } from "./setup";

describe(
  "CognitoIdentityServiceProvider terms",
  withCognitoSdk((Cognito) => {
    it("creates, updates and lists terms documents", async () => {
      const client = Cognito();
      const pool = await client.createUserPool({ PoolName: "test" });
      const UserPoolId = pool.UserPool?.Id!;
      const { UserPoolClient } = await client.createUserPoolClient({
        UserPoolId,
        ClientName: "test",
      });

      const { Terms } = await client.createTerms({
        UserPoolId,
        ClientId: UserPoolClient?.ClientId,
        TermsName: "terms-of-use",
        TermsSource: "LINK",
        Enforcement: "NONE",
        Links: { "cognito:default": "https://example.com/terms" },
      });
      expect(Terms).toMatchObject({
        ClientId: UserPoolClient?.ClientId,
        TermsName: "terms-of-use",
        TermsSource: "LINK",
        Enforcement: "NONE",
        Links: { "cognito:default": "https://example.com/terms" },
      });

      const updated = await client.updateTerms({
        UserPoolId,
        TermsId: Terms?.TermsId,
        Links: { "cognito:default": "https://example.com/terms-v2" },
      });
      expect(updated.Terms?.Links).toEqual({
        "cognito:default": "https://example.com/terms-v2",
      });
      expect(updated.Terms?.TermsName).toEqual("terms-of-use");

      const list = await client.listTerms({ UserPoolId });
      expect(list.Terms).toEqual([
        {
          TermsId: Terms?.TermsId,
          TermsName: "terms-of-use",
          Enforcement: "NONE",
          CreationDate: Terms?.CreationDate,
          LastModifiedDate: updated.Terms?.LastModifiedDate,
        },
      ]);
    });
  }),
);
