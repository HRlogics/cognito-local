import { describe, expect, it } from "vitest";
import { withCognitoSdk } from "./setup";

describe(
  "CognitoIdentityServiceProvider.adminConfirmSignUp",
  withCognitoSdk((Cognito) => {
    it("confirms a user", async () => {
      const client = Cognito();

      const pool = await client.createUserPool({
        PoolName: "test",
      });
      const userPoolId = pool.UserPool?.Id!;

      const upc = await client.createUserPoolClient({
        UserPoolId: userPoolId,
        ClientName: "test",
      });

      await client.signUp({
        UserAttributes: [{ Name: "phone_number", Value: "+61400000000" }],
        Username: "abc",
        ClientId: upc.UserPoolClient?.ClientId!,
        Password: "def",
      });

      let user = await client.adminGetUser({
        UserPoolId: userPoolId,
        Username: "abc",
      });

      expect(user.UserStatus).toEqual("UNCONFIRMED");

      await client.adminConfirmSignUp({
        UserPoolId: userPoolId,
        Username: "abc",
      });

      user = await client.adminGetUser({
        UserPoolId: userPoolId,
        Username: "abc",
      });

      expect(user.UserStatus).toEqual("CONFIRMED");
    });
  }),
);
