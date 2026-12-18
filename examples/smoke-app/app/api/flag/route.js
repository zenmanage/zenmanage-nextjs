import { NextResponse } from 'next/server';
import { getFlagValue, getServerFlag } from '@zenmanage/nextjs';
import { buildContextFromRequest } from '@zenmanage/nextjs/middleware';
import { serverOptions } from '../../../lib';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const flag = await getServerFlag({ ...serverOptions, key: 'new-checkout', defaultValue: false });
  const limit = await getFlagValue({ ...serverOptions, key: 'limit' }, 0);
  // Targeted by identifier, on the Node.js runtime.
  const beta = await getServerFlag({
    ...serverOptions,
    key: 'beta-dashboard',
    defaultValue: false,
    context: buildContextFromRequest(request),
  });

  return NextResponse.json({ enabled: flag.isEnabled(), limit, beta: beta.isEnabled() });
}
