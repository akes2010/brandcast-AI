export const CATEGORIES = ['COMPANY_OVERVIEW','PRODUCT','AUDIENCE','CUSTOMER_PROBLEM','BENEFIT','INTENDED_USE','LIMITATION','DIFFERENTIATOR','FAQ','APPROVED_CLAIM','PRICING','DISTRIBUTION','TONE','CALL_TO_ACTION'] as const;
export type Category = (typeof CATEGORIES)[number];
const ESSENTIAL: Category[] = ['COMPANY_OVERVIEW', 'PRODUCT', 'AUDIENCE', 'BENEFIT', 'CALL_TO_ACTION'];

/** Only APPROVED facts count. Brief is "ready" when all essential categories have an approved fact. Nothing is inferred. */
export function assessReadiness(facts: { category: Category; status: 'PROPOSED' | 'APPROVED' | 'REJECTED' }[]) {
  const approved = new Set(facts.filter(f => f.status === 'APPROVED').map(f => f.category));
  return {
    missing: CATEGORIES.filter(c => !approved.has(c)),
    missingEssential: ESSENTIAL.filter(c => !approved.has(c)),
    pendingReview: facts.filter(f => f.status === 'PROPOSED').length,
    ready: ESSENTIAL.every(c => approved.has(c)),
  };
}
