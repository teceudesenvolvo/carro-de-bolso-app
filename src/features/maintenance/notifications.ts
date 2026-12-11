export async function scheduleMaintenanceDateReminder(title: string, dueDate: string): Promise<string[]> {
  const due = new Date(`${dueDate}T09:00:00`);
  if (!Number.isFinite(due.getTime()) || due.getTime() <= Date.now()) return [];
  try {
    const Notifications = await import('expo-notifications');
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return [];
    const identifiers: string[] = [];
    for (const leadDays of [30, 7, 0]) {
      const triggerDate = new Date(due.getTime() - leadDays * 24 * 60 * 60 * 1000);
      if (triggerDate.getTime() <= Date.now()) continue;
      identifiers.push(await Notifications.scheduleNotificationAsync({
        content: {
          title: leadDays === 0 ? 'Manutenção prevista para hoje' : 'Manutenção se aproximando',
          body: `${title}${leadDays ? ` · faltam ${leadDays} dias` : ''}`,
          data: { type: 'maintenance', dueDate },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: triggerDate },
      }));
    }
    return identifiers;
  } catch {
    return [];
  }
}

export async function cancelMaintenanceReminders(identifiers: string[] | undefined) {
  if (!identifiers?.length) return;
  try {
    const Notifications = await import('expo-notifications');
    await Promise.all(identifiers.map((identifier) => Notifications.cancelScheduledNotificationAsync(identifier)));
  } catch {
    // Notification permission or native support can change after the reminder was saved.
  }
}
