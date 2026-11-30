import { useState } from 'react';
import { EmptyState, ErrorNotice, Loading, StatusBadge } from '../../../components/ui.tsx';
import { useApi } from '../../../hooks/useApi.ts';
import { api } from '../../../lib/api.ts';

type Request = {id:string;businessName:string;category:string;city:string;state:string;status:string;preferredStartDate:string|null;preferredEndDate:string|null;partySize:number;requestDetails:string;businessResponse:string;customerName:string;customerEmail:string;customerPhone:string;createdAt:string};
export function BusinessBookingRequests(){
  const {data,loading,error,reload}=useApi<Request[]>('/business/booking-requests');
  const [responses,setResponses]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState<string|null>(null);
  const [actionError,setActionError]=useState('');
  async function update(item:Request,status:'UNDER_REVIEW'|'AWAITING_CUSTOMER'|'ACCEPTED'|'DECLINED'){
    setBusy(item.id);setActionError('');
    try{
      await api('/booking-requests/'+item.id,{method:'PATCH',idempotencyKey:crypto.randomUUID(),body:{status,response:responses[item.id]??''}});
      reload();
    }catch(cause){setActionError(cause instanceof Error?cause.message:'The request could not be updated.');}
    finally{setBusy(null);}
  }
  return <section className="business-list">
    <p className="public-small">These are customer enquiries, not confirmed reservations. Confirm availability, final price and terms before accepting. Acceptance here does not reserve inventory or trigger payment.</p>
    {loading&&<Loading/>}{error&&<ErrorNotice message={error} retry={reload} />}{actionError&&<ErrorNotice message={actionError}/>}
    {!loading&&!error&&!(data??[]).length&&<EmptyState title="No booking requests assigned" description="Requests matching this approved business listing will appear here. Other directory enquiries are reviewed by 7EVEN operations."/>}
    {(data??[]).map(item=><article className="business-card" key={item.id}>
      <div className="business-card-header"><div><p className="eyebrow">{item.category} · {item.city}</p><h2>{item.businessName}</h2></div><StatusBadge status={item.status}/></div>
      <p><strong>Guest:</strong> {item.customerName} · {item.customerEmail} · {item.customerPhone}</p>
      <p><strong>Dates:</strong> {item.preferredStartDate??'Not specified'}{item.preferredEndDate?' to '+item.preferredEndDate:''} · <strong>Party:</strong> {item.partySize}</p>
      {item.requestDetails&&<p>{item.requestDetails}</p>}
      <label>Message to guest<textarea rows={3} maxLength={2000} value={responses[item.id]??item.businessResponse} onChange={event=>setResponses(current=>({...current,[item.id]:event.target.value}))}/></label>
      <div className="row-actions">
        <button className="btn btn-secondary btn-small" type="button" disabled={busy===item.id} onClick={()=>void update(item,'UNDER_REVIEW')}>Review</button>
        <button className="btn btn-primary btn-small" type="button" disabled={busy===item.id} onClick={()=>void update(item,'ACCEPTED')}>Accept request</button>
        <button className="btn btn-danger btn-small" type="button" disabled={busy===item.id} onClick={()=>void update(item,'DECLINED')}>Decline</button>
      </div>
    </article>)}
  </section>;
}
