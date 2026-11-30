import { describe, expect, it } from "vitest";
import { withCognitoSdk } from "./setup";

describe(
  "CognitoIdentityServiceProvider.listUserPoolClients",
  withCognitoSdk((Cognito) => {
    it("can list app clients", async () => {
      const client = Cognito();

      const pool = await client.createUserPool({
        PoolName: "test",
      });
      const userPoolId = pool.UserPool?.Id!;

      const result = await client.createUserPoolClient({
        ClientName: "test",
        UserPoolId: userPoolId,
      });

      const clientList = await client.listUserPoolClients({
        UserPoolId: userPoolId,
      });

      expect(clientList).toEqual({
        UserPoolClients: [
          {
            ClientId: result.UserPoolClient?.ClientId,
            ClientName: result.UserPoolClient?.ClientName,
            UserPoolId: userPoolId,
          },
        ],
      });
    });
  }),
);
