import { describe, expect, it } from "vitest";
import { generate } from "../../src/services/totp";
import { withCognitoSdk } from "./setup";

describe(
  "CognitoIdentityServiceProvider.verifySoftwareToken",
  withCognitoSdk((Cognito) => {
    it("verifies a generated TOTP code", async () => {
      const client = Cognito();

      const pool = await client.createUserPool({ PoolName: "test" });
      const userPoolId = pool.UserPool?.Id!;
      const upc = await client.createUserPoolClient({
        UserPoolId: userPoolId,
        ClientName: "test",
      });

      await client.adminCreateUser({
        DesiredDeliveryMediums: ["EMAIL"],
        TemporaryPassword: "def",
        UserAttributes: [{ Name: "email", Value: "example@example.com" }],
        Username: "abc",
        UserPoolId: userPoolId,
      });
      await client.adminSetUserPassword({
        Password: "Password1!",
        Permanent: true,
        Username: "abc",
        UserPoolId: userPoolId,
      });

      const auth = await client.initiateAuth({
        ClientId: upc.UserPoolClient?.ClientId!,
        AuthFlow: "USER_PASSWORD_AUTH",
        AuthParameters: { USERNAME: "abc", PASSWORD: "Password1!" },
      });
      const accessToken = auth.AuthenticationResult?.AccessToken!;

      const associate = await client.associateSoftwareToken({
        AccessToken: accessToken,
      });

      const verifyOk = await client.verifySoftwareToken({
        AccessToken: accessToken,
        UserCode: generate(associate.SecretCode!),
        FriendlyDeviceName: "Phone",
      });

      expect(verifyOk.Status).toEqual("SUCCESS");

      await expect(
        client.verifySoftwareToken({
          AccessToken: accessToken,
          UserCode: "000000",
        }),
      ).rejects.toMatchObject({
        name: "CodeMismatchException",
        message: "Incorrect confirmation code",
      });
    });

    it("returns InvalidParameterException when user has no associated secret", async () => {
      const client = Cognito();
      const pool = await client.createUserPool({ PoolName: "test" });
      const userPoolId = pool.UserPool?.Id!;
      const upc = await client.createUserPoolClient({
        UserPoolId: userPoolId,
        ClientName: "test",
      });

      await client.adminCreateUser({
        DesiredDeliveryMediums: ["EMAIL"],
        TemporaryPassword: "def",
        UserAttributes: [{ Name: "email", Value: "a@example.com" }],
        Username: "abc",
        UserPoolId: userPoolId,
      });
      await client.adminSetUserPassword({
        Password: "Password1!",
        Permanent: true,
        Username: "abc",
        UserPoolId: userPoolId,
      });

      const auth = await client.initiateAuth({
        ClientId: upc.UserPoolClient?.ClientId!,
        AuthFlow: "USER_PASSWORD_AUTH",
        AuthParameters: { USERNAME: "abc", PASSWORD: "Password1!" },
      });

      await expect(
        client.verifySoftwareToken({
          AccessToken: auth.AuthenticationResult?.AccessToken!,
          UserCode: "123456",
        }),
      ).rejects.toMatchObject({ name: "InvalidParameterException" });
    });

    it.each(["1234", "abcdef"])(
      "returns CodeMismatchException for malformed code %j",
      async (code) => {
        const client = Cognito();
        const pool = await client.createUserPool({ PoolName: "test" });
        const userPoolId = pool.UserPool?.Id!;
        const upc = await client.createUserPoolClient({
          UserPoolId: userPoolId,
          ClientName: "test",
        });

        await client.adminCreateUser({
          DesiredDeliveryMediums: ["EMAIL"],
          TemporaryPassword: "def",
          UserAttributes: [{ Name: "email", Value: "a@example.com" }],
          Username: "abc",
          UserPoolId: userPoolId,
        });
        await client.adminSetUserPassword({
          Password: "Password1!",
          Permanent: true,
          Username: "abc",
          UserPoolId: userPoolId,
        });

        const auth = await client.initiateAuth({
          ClientId: upc.UserPoolClient?.ClientId!,
          AuthFlow: "USER_PASSWORD_AUTH",
          AuthParameters: { USERNAME: "abc", PASSWORD: "Password1!" },
        });
        const accessToken = auth.AuthenticationResult?.AccessToken!;

        await client.associateSoftwareToken({ AccessToken: accessToken });

        await expect(
          client.verifySoftwareToken({
            AccessToken: accessToken,
            UserCode: code,
          }),
        ).rejects.toMatchObject({
          name: "CodeMismatchException",
          $metadata: { httpStatusCode: 400 },
        });
      },
    );
  }),
);
