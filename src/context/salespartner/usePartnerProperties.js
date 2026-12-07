import useAuth from "../useAuth";
import { useRequest } from "../hooks";
import { partnerApi } from "./partnerApi";

/**
 * Properties the partner can market: their company's, or every published listing
 * when the account isn't linked to a company yet (see partnerApi.getProperties).
 */
export function usePartnerProperties() {
  const { user } = useAuth();
  return useRequest(partnerApi.getProperties, { companyId: user?.companyId ?? "" });
}
