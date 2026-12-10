import { useState } from 'react';
import { EmptyState, ErrorNotice, Loading, StatusBadge } from '../../components/ui.tsx';
import { useApi } from '../../hooks/useApi.ts';
import { api } from '../../lib/api.ts';

type BookingRequest = {
  id: string; businessName: string; category: string; city: string; state: string;
  status: string; preferredStartDate: string | null; preferredEndDate: string | null;
  partySize: number; requestDetails: string; businessResponse: string;
  customerName: string; customerEmail: string; customerPhone: string;
  createdAt: string; revision: number;
};

export function AdminBookingRequests() {
  const {data,loading,error,reload}=useApi<BookingRequest[]>('/admin/booking-requests');
  const [responses,setResponses]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState<string|null>(null);
  const [actionError,setActionError]=useState<string|null>(null);
  async function update(request:BookingRequest,status:'UNDER_REVIEW'|'AWAITING_CUSTOMER'|'ACCEPTED'|'DECLINED') {
    setBusy(request.id);setActionError(null);
    try {
      await api('/booking-requests/'+request.id,{
        method:'PATCH',idempotencyKey:crypto.randomUUID(),
        body:{status,response:responses[request.id]??''},
      });
      reload();
    } catch(cause) {
      setActionError(cause instanceof Error?cause.message:'The booking request could not be updated.');
    } finally {setBusy(null);}
  }
  return (
    <section className="admin-records">
      <p className="public-small">Requests are saved independently from reservations. Accepting a request here does not create a reservation, reserve inventory, or initiate payment. Confirm the details with the customer and property first.</p>
      {(loading)&&<Loading/>}
      {error&&<ErrorNotice message={error} retry={reload}/>}
      {actionError&&<ErrorNotice message={actionError} retry={reload}/>}
      {!loading&&!error&&!(data??[]).length&&<EmptyState title="No booking requests" description="Customer requests submitted through the public directory will appear here."/>}
      <div className="business-list">
        {(data??[]).map(request=>(
          <article className="business-card" key={request.id}>
            <div className="business-card-header">
              <div><p className="eyebrow">{request.category} · {request.city}, {request.state}</p><h2>{request.businessName}</h2></div>
              <StatusBadge status={request.status}/>
            </div>
            <p><strong>Customer:</strong> {request.customerName} · {request.customerEmail} {request.customerPhone}</p>
            <p><strong>Preferred dates:</strong> {request.preferredStartDate??'Not specified'}{request.preferredEndDate?' to '+request.preferredEndDate:''} · <strong>Party size:</strong> {request.partySize}</p>
            {request.requestDetails&&<p>{request.requestDetails}</p>}
            {request.businessResponse&&<p><strong>Previous response:</strong> {request.businessResponse}</p>}
            <label>Response to customer<textarea rows={3} maxLength={2000} value={responses[request.id]??request.businessResponse} onChange={event=>setResponses(current=>({...current,[request.id]:event.target.value}))}/></label>
            <div className="row-actions">
              <button className="btn btn-secondary btn-small" type="button" disabled={busy===request.id} onClick={()=>void update(request,'UNDER_REVIEW')}>Mark under review</button>
              <button className="btn btn-primary btn-small" type="button" disabled={busy===request.id} onClick={()=>void update(request,'ACCEPTED')}>Accept request</button>
              <button className="btn btn-danger btn-small" type="button" disabled={busy===request.id} onClick={()=>void update(request,'DECLINED')}>Decline</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
