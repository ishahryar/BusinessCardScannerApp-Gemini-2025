import { ContactInfo, Crm } from '../types';

// ---------------------------------------------------------------------------
// NOT IMPLEMENTED.
//
// This module previously simulated a CRM sync with `setTimeout` and
// `Math.random() > 0.1`, reporting "Successfully synced" roughly 90% of the
// time. No request was ever made and no contact was ever stored, so anyone
// relying on those green success messages was losing every lead they scanned.
//
// Reporting success for work that did not happen is worse than reporting
// nothing, so the simulation has been removed rather than left in place. Real
// persistence lands in Phase 1 (see docs/ROADMAP.md), where contacts are
// written to the application's own database; outbound sync to HubSpot and
// Salesforce follows in Phase 4.
// ---------------------------------------------------------------------------

export interface CrmSyncResult {
  success: boolean;
  message: string;
  /** True while no CRM backend exists, so the UI can explain rather than fail. */
  notImplemented: boolean;
}

export const CRM_NOT_IMPLEMENTED_MESSAGE =
  'CRM sync is not connected yet, so this contact has not been saved anywhere. ' +
  'Copy the details before scanning the next card.';

export const syncToCrm = async (
  _contact: ContactInfo,
  _crm: Crm
): Promise<CrmSyncResult> => {
  return {
    success: false,
    message: CRM_NOT_IMPLEMENTED_MESSAGE,
    notImplemented: true,
  };
};
