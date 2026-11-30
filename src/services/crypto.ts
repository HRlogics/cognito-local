import {
  buildClient,
  CommitmentPolicy,
  KmsKeyringNode,
} from "@aws-crypto/client-node";
import { KMS, type KMSClientConfig } from "@aws-sdk/client-kms";
import type { Context } from "./context";

export interface KMSConfig {
  KMSKeyId?: string;
  KMSKeyAlias?: string;
}

const { encrypt } = buildClient(CommitmentPolicy.REQUIRE_ENCRYPT_ALLOW_DECRYPT);

export class CryptoService {
  _keyringNode?: KmsKeyringNode;
  config?: KMSConfig & KMSClientConfig;

  constructor(config?: KMSConfig) {
    this.config = config;
  }

  get keyringNode(): KmsKeyringNode {
    if (this._keyringNode) {
      return this._keyringNode;
    }

    if (!this.config?.KMSKeyAlias || !this.config.KMSKeyId) {
      throw new Error(
        "KMSConfig.KMSKeyAlias and KMSConfig.KMSKeyId is required when using a CustomEmailSender trigger.",
      );
    }

    const { KMSKeyId, KMSKeyAlias, ...clientConfig } = this.config;

    const generatorKeyId = KMSKeyAlias;
    const keyIds = [KMSKeyId];
    // the keyring asks for a client on every KMS call; a v3 client owns its connection
    // pool, so hand back one client instead of a new one each time
    const kms = new KMS(clientConfig);

    this._keyringNode = new KmsKeyringNode({
      generatorKeyId,
      keyIds,
      clientProvider: () => kms,
    });

    return this._keyringNode;
  }

  async encrypt(ctx: Context, plaintext: string): Promise<string> {
    ctx.logger.debug({ plaintext }, "encrypting code");

    const { result } = await encrypt(this.keyringNode, plaintext);

    const encryptedCode = result.toString("base64");

    ctx.logger.debug({ encryptedCode }, "code succesfully encrypted");

    return encryptedCode;
  }
}
