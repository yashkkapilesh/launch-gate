export function track(event: string, props: Record<string, unknown>) {
  window.analytics?.track(event, props);
}
