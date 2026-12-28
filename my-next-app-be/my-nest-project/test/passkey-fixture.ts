import { isoCBOR } from '@simplewebauthn/server/helpers';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';

function sha256(value: string | Buffer) {
  return createHash('sha256').update(value).digest();
}

// Generate fresh WebAuthn responses so the real server verifier runs even without a device.
export function testAuthenticator(origin: string) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const coseKey = isoCBOR.encode(new Map<number, number | Buffer>([
    [1, 2], [3, -7], [-1, 1], [-2, Buffer.from(x!, 'base64url')], [-3, Buffer.from(y!, 'base64url')],
  ]));
  const rpIdHash = sha256(new URL(origin).hostname);
  const credentialId = randomBytes(32);
  const id = credentialId.toString('base64url');
  const credential = { type: 'public-key', id, rawId: id, clientExtensionResults: {} };

  return {
    register(challenge: string) {
      const client = JSON.stringify({ type: 'webauthn.create', challenge, origin });
      // User present + verified, attested credential, zero counter and AAGUID.
      const authData = Buffer.concat([
        rpIdHash, Buffer.from([0x45]), Buffer.alloc(20), Buffer.from([0, credentialId.length]), credentialId, coseKey,
      ]);
      const attestation = isoCBOR.encode(new Map<string, string | Buffer | Map<string, never>>([
        ['fmt', 'none'], ['attStmt', new Map<string, never>()], ['authData', authData],
      ]));
      return {
        ...credential, response: {
          clientDataJSON: Buffer.from(client).toString('base64url'),
          attestationObject: Buffer.from(attestation).toString('base64url'),
        },
      };
    },
    login(challenge: string, userHandle: string, verified = true) {
      const client = JSON.stringify({ type: 'webauthn.get', challenge, origin });
      const authData = Buffer.concat([rpIdHash, Buffer.from([verified ? 5 : 1, 0, 0, 0, 0])]);
      const signature = sign('sha256', Buffer.concat([authData, sha256(client)]), privateKey);
      return {
        ...credential, response: {
          clientDataJSON: Buffer.from(client).toString('base64url'),
          authenticatorData: authData.toString('base64url'),
          signature: signature.toString('base64url'), userHandle,
        },
      };
    },
  };
}
