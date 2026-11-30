import { describe, expect, it } from "vitest";
import { withCognitoSdk } from "./setup";

describe(
  "CognitoIdentityServiceProvider managed login branding",
  withCognitoSdk((Cognito) => {
    it("creates, updates and finds a style by app client", async () => {
      const client = Cognito();
      const pool = await client.createUserPool({ PoolName: "test" });
      const UserPoolId = pool.UserPool?.Id!;
      const { UserPoolClient } = await client.createUserPoolClient({
        UserPoolId,
        ClientName: "test",
      });
      const ClientId = UserPoolClient?.ClientId;

      const { ManagedLoginBranding } = await client.createManagedLoginBranding({
        UserPoolId,
        ClientId,
        UseCognitoProvidedValues: true,
      });
      expect(ManagedLoginBranding?.UseCognitoProvidedValues).toBe(true);

      await client.updateManagedLoginBranding({
        UserPoolId,
        ManagedLoginBrandingId: ManagedLoginBranding?.ManagedLoginBrandingId,
        Settings: { components: {} },
      });

      const byClient = await client.describeManagedLoginBrandingByClient({
        UserPoolId,
        ClientId,
      });
      expect(byClient.ManagedLoginBranding).toMatchObject({
        ManagedLoginBrandingId: ManagedLoginBranding?.ManagedLoginBrandingId,
        UseCognitoProvidedValues: true,
        Settings: { components: {} },
      });
    });
  }),
);
