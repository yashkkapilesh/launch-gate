# Rollback: Team invites

## Trigger

Roll back if invite emails bounce above 5% for 15 minutes, if accept errors exceed 1%, or
if support sees more than 10 invite tickets in the first hour.

## Steps

1. Turn off the `team_invites` flag for all workspaces.
2. Pending invites stay in the database; links show "Invites are paused".
3. Post in #launch-team-invites and update the status page.
