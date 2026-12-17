// Message with an icon and a text: the state never relies on colour alone.

import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export type BannerTone = 'info' | 'success' | 'warning' | 'danger';

const ICONS: Record<BannerTone, IconName> = { info: 'info', success: 'check', warning: 'alert', danger: 'alert' };

export function Banner({ tone = 'info', children, live = false }: { tone?: BannerTone; children: ReactNode; live?: boolean }) {
  return (
    <div className={`banner banner-${tone}`} role={live ? (tone === 'danger' ? 'alert' : 'status') : undefined}>
      <Icon name={ICONS[tone]} />
      <div className="grow">{children}</div>
    </div>
  );
}
