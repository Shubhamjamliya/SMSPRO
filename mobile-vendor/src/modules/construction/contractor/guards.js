// @native
import ContractorProtectedRoute from "@/modules/construction/contractor/components/ContractorProtectedRoute";
export const Approved = ({ children }) => <ContractorProtectedRoute requireApproved>{children}</ContractorProtectedRoute>;
export const Onboarding = ({ children }) => <ContractorProtectedRoute allowOnboarding>{children}</ContractorProtectedRoute>;
export const Pending = ({ children }) => <ContractorProtectedRoute allowPending>{children}</ContractorProtectedRoute>;
