import {CheckCircle2,Clock} from "lucide-react";
import {useTranslation} from "react-i18next";
import type {Invite} from "../services/invitations";
import "./memberStatus.css";

const inviteStatusLabels:Record<Invite["status"],string>={
 pending:"Convite aguardando aceite",
 accepted:"Convite aceito",
 declined:"Convite recusado",
 revoked:"Acesso removido",
};

/** Payment and permission to access a shared record are independent fields. */
export function PaymentStatus({paid}:{paid:boolean}){
 const {t}=useTranslation();
 return <span className={"status payment-status "+(paid?"won":"pending")} data-payment-status={paid?"confirmed":"pending"}>
  {paid?<CheckCircle2 size={13} aria-hidden="true"/>:<Clock size={13} aria-hidden="true"/>}
  {t(paid?"Pagamento confirmado":"Pagamento pendente")}
 </span>;
}

export function InviteStatus({status}:{status:Invite["status"]}){
 const {t}=useTranslation();
 return <small className="member-invite-status" data-invite-status={status}>{t(inviteStatusLabels[status])}</small>;
}

export function MemberStatus({paid,status}:{paid:boolean;status?:Invite["status"]}){
 return <div className="member-status-summary"><PaymentStatus paid={paid}/>{status&&<InviteStatus status={status}/>}</div>;
}
