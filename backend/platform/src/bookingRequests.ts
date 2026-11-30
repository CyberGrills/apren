import { randomUUID } from 'node:crypto';
import type { Express, Request, Response, NextFunction } from 'express';
import type { Pool } from 'pg';
import type { SessionUser } from '@7even/contracts';
import { z } from 'zod';
import { fail, one, rows } from './db.ts';
import type { Connection } from './db.ts';
import * as S from './store.ts';

type Work = (db: Connection, actor: SessionUser) => Promise<unknown>;
interface Context {
  pool: Pool;
  actor: (res: Response) => SessionUser;
  mutate: (req: Request, res: Response, work: Work) => Promise<unknown>;
}
const uuid = z.uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const createInput = z.strictObject({
  listingId: z.string().trim().min(1).max(180),
  businessName: z.string().trim().min(2).max(180),
  category: z.enum(['STAY','DINING','EXPERIENCE']),
  city: z.string().trim().max(120).default(''),
  state: z.string().trim().max(120).default(''),
  preferredStartDate: date.nullable().optional(),
  preferredEndDate: date.nullable().optional(),
  partySize: z.number().int().min(1).max(50).default(1),
  requestDetails: z.string().trim().max(2000).default(''),
});
const updateInput = z.strictObject({
  status: z.enum(['UNDER_REVIEW','AWAITING_CUSTOMER','ACCEPTED','DECLINED','CANCELLED','CONVERTED']),
  response: z.string().trim().max(2000).default(''),
});
const selectSql = `
  SELECT br.booking_request_id,br.listing_id,br.business_name,br.category_code,br.city,br.state,
         br.preferred_start_date::text,br.preferred_end_date::text,br.party_size,br.request_details,
         br.status_code,br.business_response,br.revision,br.created_at,br.updated_at,
         u.display_name AS customer_name,u.email AS customer_email,u.phone AS customer_phone
    FROM seven.booking_requests br
    JOIN seven.users u ON u.user_id=br.customer_id`;

function role(actor: SessionUser, allowed: string[]): void {
  if (!allowed.includes(actor.role)) fail(403,'FORBIDDEN','This account cannot access booking requests.');
}
function project(r: Record<string, unknown>) {
  return {
    id:r.booking_request_id, listingId:r.listing_id, businessName:r.business_name,
    category:r.category_code, city:r.city, state:r.state,
    preferredStartDate:r.preferred_start_date, preferredEndDate:r.preferred_end_date,
    partySize:r.party_size, requestDetails:r.request_details, status:r.status_code,
    businessResponse:r.business_response, revision:r.revision,
    createdAt:r.created_at, updatedAt:r.updated_at,
    customerName:r.customer_name, customerEmail:r.customer_email, customerPhone:r.customer_phone,
  };
}

export function mountBookingRequests(app: Express, {pool,actor,mutate}: Context): void {
  app.post('/api/booking-requests', async (req,res,next:NextFunction) => {
    try {
      const result = await mutate(req,res,async(db,user) => {
        role(user,['CUSTOMER']);
        const input = createInput.parse(req.body);
        if (input.preferredStartDate && input.preferredEndDate &&
            input.preferredEndDate < input.preferredStartDate)
          return fail(422,'INVALID_DATES','The end date must be on or after the start date.');
        const matchingBusinesses = await rows<{business_id:string}>(
          db,
          `SELECT business_id FROM seven.businesses
            WHERE lower(btrim(business_name))=lower(btrim($1))
              AND lower(btrim(city))=lower(btrim($2))
            ORDER BY business_id LIMIT 2`,
          [input.businessName,input.city],
        );
        const linkedBusinessId = matchingBusinesses.length === 1 ? matchingBusinesses[0]!.business_id : null;
        const id = randomUUID();
        await db.query(
          `INSERT INTO seven.booking_requests
           (booking_request_id,customer_id,business_id,listing_id,business_name,category_code,city,state,
            preferred_start_date,preferred_end_date,party_size,request_details)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [id,user.id,linkedBusinessId,input.listingId,input.businessName,input.category,input.city,input.state,
           input.preferredStartDate ?? null,input.preferredEndDate ?? null,input.partySize,input.requestDetails],
        );
        if(linkedBusinessId) {
          const owners = await rows<{user_id:string}>(
            db,
            `SELECT m.user_id FROM seven.memberships m JOIN seven.roles r USING(role_id)
              WHERE m.business_id=$1 AND m.is_active AND r.role_code IN ('BUSINESS_OWNER','RECEPTION')`,
            [linkedBusinessId],
          );
          for(const owner of owners)
            await S.notify(db,owner.user_id,'New 7EVEN booking request',
              `A customer has requested a booking at ${input.businessName}. Review the request in your business workspace.`,
              '/business');
        }
        await S.audit(db,user,null,'booking_request.submitted',id,input.businessName);
        await S.notify(db,user.id,'Booking request received',
          `Your request for ${input.businessName} has been saved. 7EVEN will review it and confirm next steps.`,
          '/app/bookings');
        const saved = await one(db,`${selectSql} WHERE br.booking_request_id=$1`,[id]);
        return project(saved!);
      });
      if(!res.headersSent) res.json({data:result});
    } catch(error){next(error);}
  });

  app.get('/api/me/booking-requests', async (_req,res,next:NextFunction) => {
    try {
      const user=actor(res); role(user,['CUSTOMER']);
      const found=await rows(pool,`${selectSql} WHERE br.customer_id=$1 ORDER BY br.created_at DESC LIMIT 100`,[user.id]);
      res.json({data:found.map(project)});
    } catch(error){next(error);}
  });

  app.get('/api/business/booking-requests', async (_req,res,next:NextFunction) => {
    try {
      const user=actor(res); role(user,['BUSINESS_OWNER','RECEPTION']);
      if(!user.businessId) return fail(403,'BUSINESS_ACCESS_REQUIRED','This account is not linked to a business.');
      const found=await rows(pool,`${selectSql}
        JOIN seven.businesses b ON b.business_id=br.business_id
        WHERE br.business_id=$1 ORDER BY br.created_at DESC LIMIT 200`,[user.businessId]);
      res.json({data:found.map(project)});
    } catch(error){next(error);}
  });

  app.get('/api/admin/booking-requests', async (_req,res,next:NextFunction) => {
    try {
      const user=actor(res); role(user,['ADMIN']);
      const found=await rows(pool,`${selectSql} ORDER BY br.created_at DESC LIMIT 500`);
      res.json({data:found.map(project)});
    } catch(error){next(error);}
  });

  app.patch('/api/booking-requests/:id', async (req,res,next:NextFunction) => {
    try {
      const user=actor(res);
      const requestId=uuid.parse(req.params.id);
      const input=updateInput.parse(req.body);
      const result=await mutate(req,res,async(db,acting) => {
        const current=await one(db,'SELECT * FROM seven.booking_requests WHERE booking_request_id=$1 FOR UPDATE',[requestId]);
        if(!current) return fail(404,'NOT_FOUND','Booking request not found.');
        if(acting.role==='ADMIN') {
          // Platform operations can triage every request, including directory listings not yet linked to a business.
        } else {
          role(acting,['BUSINESS_OWNER','RECEPTION']);
          if(!acting.businessId || !current.business_id || acting.businessId!==current.business_id)
            return fail(403,'FORBIDDEN','This request is not assigned to your business.');
        }
        if(['ACCEPTED','DECLINED','CONVERTED'].includes(current.status_code))
          return fail(409,'REQUEST_FINAL','This request has already reached a final state.');
        await db.query(
          `UPDATE seven.booking_requests SET status_code=$2,business_response=$3,
           responded_by=$4,responded_at=now(),revision=revision+1,updated_at=now()
           WHERE booking_request_id=$1`,
          [requestId,input.status,input.response,acting.id],
        );
        await S.audit(db,acting,current.business_id,'booking_request.status_changed',requestId,input.status);
        await S.notify(db,current.customer_id,'Booking request updated',
          `Your request for ${current.business_name} is now ${input.status.replaceAll('_',' ').toLowerCase()}.${input.response ? ' '+input.response : ''}`,
          '/app/bookings');
        const saved=await one(db,`${selectSql} WHERE br.booking_request_id=$1`,[requestId]);
        return project(saved!);
      });
      if(!res.headersSent) res.json({data:result});
    } catch(error){next(error);}
  });
}
