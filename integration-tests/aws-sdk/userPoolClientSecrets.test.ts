import { describe, expect, it } from "vitest";
import { withCognitoSdk } from "./setup";

describe(
  "CognitoIdentityServiceProvider client secrets",
  withCognitoSdk((Cognito) => {
    it("rotates a client secret", async () => {
      const client = Cognito();
      const pool = await client.createUserPool({ PoolName: "test" });
      const UserPoolId = pool.UserPool?.Id!;
      const { UserPoolClient } = await client.createUserPoolClient({
        UserPoolId,
        ClientName: "test",
        GenerateSecret: true,
      });
      const ClientId = UserPoolClient?.ClientId!;

      const [original] = (
        await client.listUserPoolClientSecrets({ UserPoolId, ClientId })
      ).ClientSecrets!;
      expect(original.ClientSecretId).toMatch(
        new RegExp(`^${ClientId}--\\d+$`),
      );
      expect(original.ClientSecretValue).toBeUndefined();

      const added = await client.addUserPoolClientSecret({
        UserPoolId,
        ClientId,
      });
      expect(added.ClientSecretDescriptor?.ClientSecretValue).toBeDefined();
      expect(
        added.ClientSecretDescriptor?.ClientSecretCreateDate,
      ).toBeInstanceOf(Date);

      await expect(
        client.addUserPoolClientSecret({ UserPoolId, ClientId }),
      ).rejects.toMatchObject({ name: "LimitExceededException" });

      await client.deleteUserPoolClientSecret({
        UserPoolId,
        ClientId,
        ClientSecretId: original.ClientSecretId,
      });

      const { UserPoolClient: after } = await client.describeUserPoolClient({
        UserPoolId,
        ClientId,
      });
      expect(after?.ClientSecret).toEqual(
        added.ClientSecretDescriptor?.ClientSecretValue,
      );

      await expect(
        client.deleteUserPoolClientSecret({
          UserPoolId,
          ClientId,
          ClientSecretId: added.ClientSecretDescriptor?.ClientSecretId,
        }),
      ).rejects.toMatchObject({ name: "InvalidParameterException" });
    });

    it("does not return a secret the caller provided", async () => {
      const client = Cognito();
      const pool = await client.createUserPool({ PoolName: "test" });
      const UserPoolId = pool.UserPool?.Id!;
      const { UserPoolClient } = await client.createUserPoolClient({
        UserPoolId,
        ClientName: "test",
        GenerateSecret: true,
      });

      const added = await client.addUserPoolClientSecret({
        UserPoolId,
        ClientId: UserPoolClient?.ClientId,
        ClientSecret: "my-own-secret",
      });

      expect(added.ClientSecretDescriptor?.ClientSecretId).toBeDefined();
      expect(added.ClientSecretDescriptor?.ClientSecretValue).toBeUndefined();
    });
  }),
);
