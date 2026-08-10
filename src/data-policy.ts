export const DATA_POLICY = {
  requiredCloudSync: ['cycleData', 'periodHistory', 'bestieRelationships', 'bestieNotifications', 'bestieResponses'],
  consentRequiredCloudSync: ['moodLogs', 'weightLogs', 'supplementLogs', 'interventionState'],
  neverPersist: ['pmsChatMessages', 'pmsPromptText', 'pmsModelResponses'],
} as const;

export type DataPolicyCategory = keyof typeof DATA_POLICY;

export function getDataPolicyCategory(key: string): DataPolicyCategory | null {
  for (const [category, keys] of Object.entries(DATA_POLICY)) {
    if ((keys as readonly string[]).includes(key)) return category as DataPolicyCategory;
  }
  return null;
}
