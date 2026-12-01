import { finished } from 'node:stream/promises';
import type { RequestListener } from 'node:http';
import type { NextApiRequest, NextApiResponse } from 'next';

let server: Promise<RequestListener> | undefined;

function getServer() {
  server ??= import('my-nest-project/http')
    .then(({ createApi }) => createApi())
    .then((app) => app.getHttpAdapter().getInstance() as RequestListener)
    .catch((error: unknown) => {
      server = undefined;
      throw error;
    });

  return server;
}

export const config = {
  api: { bodyParser: false, externalResolver: true },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const serve = await getServer();

  // Let Express parse the URL and use its own response methods.
  Reflect.deleteProperty(req, 'query');
  for (const method of ['status', 'send', 'json', 'redirect']) {
    Reflect.deleteProperty(res, method);
  }

  serve(req, res);
  await finished(res, { cleanup: true });
}
