import { getFlagValue, getServerFlag } from '@zenmanage/nextjs';
import { serverOptions } from '../lib';
import { ClientValues } from './client-values';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const checkout = await getServerFlag({
    ...serverOptions,
    key: 'new-checkout',
    defaultValue: false,
  });
  const limit = await getFlagValue({ ...serverOptions, key: 'limit' }, 0);
  const theme = await getFlagValue({ ...serverOptions, key: 'theme' }, { color: 'plain' });
  // A number flag read as a boolean is off, even with a `true` fallback.
  const zero = await getFlagValue({ ...serverOptions, key: 'zero' }, true);

  return (
    <main>
      <p id="server">{`server:checkout=${checkout.isEnabled()};limit=${limit};theme=${theme.color};zero=${zero}`}</p>
      <ClientValues />
    </main>
  );
}
