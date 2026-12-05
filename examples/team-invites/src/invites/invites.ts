import { isEnabled } from '../flags';
import { track } from '../analytics/track';
import { INVITE_TTL_DAYS, MAX_PENDING_INVITES } from './config';

export async function sendInvite(workspace: Workspace, email: string, role: Role) {
  if (!isEnabled('team_invites', workspace)) throw new FeatureDisabled('team_invites');
  if ((await workspace.pendingInvites()).length >= MAX_PENDING_INVITES) throw new TooManyInvites();
  const invite = await workspace.createInvite({ email, role, ttlDays: INVITE_TTL_DAYS });
  track('invite_sent', { workspaceId: workspace.id, role });
  return invite;
}

export async function acceptInvite(token: string, user: User) {
  const invite = await Invites.byToken(token);
  if (invite.expired()) throw new InviteExpired();
  await invite.workspace.addMember(user, invite.role);
  track('invite_accepted', { workspaceId: invite.workspace.id });
}

export async function revokeInvite(invite: Invite, by: User) {
  await invite.revoke(by);
  track('invite_revoked', { workspaceId: invite.workspace.id });
}
