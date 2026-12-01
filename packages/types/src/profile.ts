export type ProfileSnapshot = {
  name: string;
  timezone: string;
  onboardingStep: number;
  profile: {
    jobTitle: string | null; specialty: string | null; sector: string | null; selfLevel: string | null;
    technicalInterests: string[]; everydayInterests: string[]; goals: string[];
  } | null;
  schedule: { days: number[]; slots: string[]; minutes: number; pushConsent: boolean } | null;
  memberships: {
    companyId: string; alias: string | null; rankingOptIn: boolean;
    company: { name: string }; team: { name: string } | null;
  }[];
  companyRequests: { name: string; status: 'PENDING' | 'APPROVED' | 'REJECTED' }[];
};
