import type { Context } from '@deepseek-ai/cordis'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import { GrowthPanel } from './GrowthPanel.tsx'
import { TeamPanel } from './TeamPanel.tsx'

const PANEL_ID = 'dsh-gamebot-growth' as MainPanelId
const TEAM_PANEL_ID = 'dsh-gamebot-team' as MainPanelId

function TeamIcon({ size }: SidebarPanelIconOwnerProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="6" cy="7" r="2.5" />
    <circle cx="18" cy="7" r="2.5" />
    <circle cx="12" cy="17" r="2.5" />
    <path d="M8.2 8.4 10.6 15M15.8 8.4 13.4 15M8.5 7h7" />
  </svg>
}

function SproutIcon({ size }: SidebarPanelIconOwnerProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 21v-9" />
    <path d="M12 12c0-4 3-7 8-7 0 5-3 8-8 7Z" />
    <path d="M12 15c0-3-2.5-5.5-7-5.5 0 4 2.5 6 7 5.5Z" />
  </svg>
}

export const inject = ['slots', 'locale']

/** Registers the team panel and the older pipeline panel in dsh's main area, each with an entry in the left panel list. */
export function apply(ctx: Context): void {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: TEAM_PANEL_ID }, TeamPanel))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: TEAM_PANEL_ID, order: 20, label: '队伍' }, TeamIcon))
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, GrowthPanel))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 21, label: '生长' }, SproutIcon))
}
