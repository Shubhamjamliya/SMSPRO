import contractorApi from "../services/contractorApi";
import IncomingCall from "../../shared/IncomingCall";

const api = {
  incoming: contractorApi.getIncomingVideoCall,
  accept: contractorApi.acceptVideoCall,
  decline: contractorApi.declineVideoCall,
  end: contractorApi.endVideoCall,
};

/** The customer's call, ringing on whatever page the contractor is on. They show the site, so the back camera. */
export default function IncomingVideoCall() {
  return <IncomingCall api={api} remoteLabel="the customer" hint="Show them the site." rearCamera />;
}
