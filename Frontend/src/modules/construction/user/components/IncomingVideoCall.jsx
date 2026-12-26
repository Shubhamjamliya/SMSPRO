import constructionApi from "../services/api";
import IncomingCall from "../../shared/IncomingCall";

const api = {
  incoming: constructionApi.getIncomingCall,
  accept: constructionApi.acceptCall,
  decline: constructionApi.declineCall,
  end: constructionApi.finishCall,
};

/** The contractor's call from a running project, ringing on any Construction page the customer has open. */
export default function IncomingVideoCall() {
  return <IncomingCall api={api} remoteLabel="your contractor" hint="They want to show you the work." />;
}
