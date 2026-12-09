import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../server/index.ts';
import { initializeMultiTenantSchema } from '../server/db/database.ts';
import { seedInitialPlatform } from '../server/db/seed.ts';

describe('K-Connect Full SaaS API & Vercel Serverless Regression Suite', () => {
  const runId = `${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
  const slug = `reg_shop_${runId}`;
  const phone = `97${Math.floor(10000000 + Math.random() * 89999999)}`;
  const email = `owner_${runId}@repairlab.in`;

  let token = '';
  let customerId = '';
  let deviceId = '';
  let jobId = '';
  let quotationId = '';
  let invoiceId = '';
  let itemId = '';
  let salvageId = '';
  let staffUserId = '';

  beforeAll(async () => {
    await initializeMultiTenantSchema();
    await seedInitialPlatform();

    const regRes = await request(app).post('/api/public/register').send({
      shopName: `Regression Workshop ${runId}`,
      slug,
      ownerName: 'Vikram Sethu',
      phone,
      email,
      username: 'owner_reg',
      password: 'Password@123',
      city: 'Madurai',
      state: 'Tamil Nadu',
    });
    expect(regRes.status).toBe(200);
    expect(regRes.body.success).toBe(true);
    token = regRes.body.token;
  });

  it('restores Vercel ?__path rewrite URLs while preserving query params', async () => {
    const res = await request(app)
      .get('/api?__path=/api/public/check-availability&slug=' + slug)
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.slug.available).toBe(false);
  });

  it('auto-seeds inventory categories/locations, supports stock creation & delta adjustment, and salvage harvesting', async () => {
    const catRes = await request(app)
      .get('/api/inventory/categories')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(catRes.body.data.length).toBeGreaterThanOrEqual(6);

    const locRes = await request(app)
      .get('/api/inventory/locations')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(locRes.body.data.length).toBeGreaterThanOrEqual(1);

    const itemRes = await request(app)
      .post('/api/inventory/items')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'MacBook A2337 LCD Assembly',
        categoryId: catRes.body.data[0].id,
        itemType: 'NEW_PART',
        costPrice: 12000,
        sellingPrice: 16500,
        initialQuantity: 4,
        minReorderLevel: 1,
      })
      .expect(200);
    expect(itemRes.body.data.quantityOnHand).toBe(4);
    itemId = itemRes.body.data.itemId;

    const adjRes = await request(app)
      .put(`/api/inventory/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantityDelta: -1, transactionType: 'USAGE', notes: 'Used for job bench' })
      .expect(200);
    expect(adjRes.body.data.newQuantity).toBe(3);

    const detailRes = await request(app)
      .get(`/api/inventory/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(detailRes.body.data.transactions.length).toBeGreaterThanOrEqual(2);

    const salvRes = await request(app)
      .post('/api/inventory/salvage')
      .set('Authorization', `Bearer ${token}`)
      .send({
        equipmentType: 'LAPTOP',
        brand: 'Lenovo',
        modelName: 'ThinkPad T480',
        acquisitionType: 'PURCHASED_SCRAP',
        acquisitionCost: 3500,
      })
      .expect(200);
    salvageId = salvRes.body.data.salvageId;

    const harvRes = await request(app)
      .post(`/api/inventory/salvage/${salvageId}/harvest`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        harvestedParts: [
          { partName: 'FHD IPS Panel', categoryId: catRes.body.data[0].id, testedCondition: 'GRADE_A_WORKING', estimatedValue: 2000, sellingPrice: 3800 },
        ],
      })
      .expect(200);
    expect(harvRes.body.data.harvestedCount).toBe(1);

    const listSalvRes = await request(app)
      .get('/api/inventory/salvage')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(listSalvRes.body.data.length).toBe(1);
    expect(Number(listSalvRes.body.data[0].harvested_parts_count)).toBe(1);
  });

  it('creates customer, device, job and runs full technician inspection, diagnosis, repair plan, parts & quotation/invoice billing', async () => {
    const custRes = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: 'Arjun Nair', primaryPhone: '9840123456', email: 'arjun@client.in' })
      .expect(200);
    customerId = custRes.body.data.id;

    const devRes = await request(app)
      .post(`/api/customers/${customerId}/devices`)
      .set('Authorization', `Bearer ${token}`)
      .send({ equipmentType: 'LAPTOP', brand: 'HP', modelName: 'EliteBook 840 G8', passcode: 'WIN999' })
      .expect(200);
    deviceId = devRes.body.data.id;

    const jobRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({ customerId, deviceId, serviceCategory: 'MOTHERBOARD_REPAIR', reportedIssue: 'No charging / burnt USB-C controller' })
      .expect(200);
    jobId = jobRes.body.data.id;

    // Inspection with UI payload fields
    await request(app)
      .post(`/api/jobs/${jobId}/inspection`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        powerStatus: 'NO_POWER',
        waterDamageDetected: false,
        shortCircuitDetected: true,
        inspectionNotes: '5V rail shorted to ground',
        checklistItems: [{ name: 'Display hinge intact', isChecked: true }],
        transitionToUnderInspection: true,
      })
      .expect(200);

    // Diagnosis with UI payload fields
    const diagRes = await request(app)
      .post(`/api/jobs/${jobId}/diagnosis`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        rootCauseAnalysis: 'Damaged TPS65987 USB-C PD IC',
        voltageRailsChecked: '3V3=0V, 19V=0V',
        faultyComponentsIdentified: 'U7200 PD Controller',
        recommendedAction: 'Replace PD IC & ultrasonic clean',
        transitionStatus: true,
      })
      .expect(200);
    expect(diagRes.body.data.newStatus).toBe('DIAGNOSIS_COMPLETED');

    await request(app)
      .post(`/api/jobs/${jobId}/repair-plan`)
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceName: 'Micro-Soldering PD IC Replacement', laborCharge: 1800, taxRate: 18 })
      .expect(200);

    await request(app)
      .post(`/api/jobs/${jobId}/parts`)
      .set('Authorization', `Bearer ${token}`)
      .send({ partName: 'TPS65987 IC', quantity: 1, unitSellingPrice: 950 })
      .expect(200);

    await request(app)
      .post(`/api/jobs/${jobId}/activities`)
      .set('Authorization', `Bearer ${token}`)
      .send({ activityTitle: 'IC Reballing', description: 'Replaced PD chip under microscope', timeSpentMinutes: 45, transitionToUnderRepair: true })
      .expect(200);

    await request(app)
      .post(`/api/jobs/${jobId}/notes`)
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Voltage rails normal after IC replacement', noteType: 'INTERNAL' })
      .expect(200);

    // Create quotation, toggle GST, approve
    const quoRes = await request(app)
      .post('/api/billing/quotations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        jobId,
        isGstQuotation: true,
        items: [
          { itemType: 'PART', description: 'TPS65987 IC', quantity: 1, unitPrice: 950, taxRate: 18 },
          { itemType: 'LABOR', description: 'Board Micro-Soldering', quantity: 1, unitPrice: 1800, taxRate: 18 },
        ],
      })
      .expect(200);
    quotationId = quoRes.body.data.quotationId;
    expect(quoRes.body.data.totalAmount).toBeCloseTo(3245, 1);

    await request(app)
      .get(`/api/billing/quotations/${quotationId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app)
      .put(`/api/billing/quotations/${quotationId}/gst`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isGst: false })
      .expect(200);

    await request(app)
      .post(`/api/billing/quotations/${quotationId}/approve`)
      .set('Authorization', `Bearer ${token}`)
      .send({ approvalStatus: 'APPROVED', approvedAmount: 2750, approvalMethod: 'WHATSAPP', customerContactUsed: '9840123456' })
      .expect(200);

    // Complete repair & create invoice + payment receipt
    await request(app)
      .post(`/api/jobs/${jobId}/complete`)
      .set('Authorization', `Bearer ${token}`)
      .send({ summaryNotes: 'Charging & battery calibration verified' })
      .expect(200);

    const invRes = await request(app)
      .post('/api/billing/invoices')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerId,
        serviceJobId: jobId,
        isGstInvoice: true,
        items: [{ itemType: 'LABOR', description: 'USB-C PD IC Repair', quantity: 1, unitPrice: 2000, taxRate: 18 }],
      })
      .expect(200);
    invoiceId = invRes.body.data.invoiceId;
    expect(invRes.body.data.balanceDue).toBeCloseTo(2360, 1);

    const invDetailRes = await request(app)
      .get(`/api/billing/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(invDetailRes.body.data.items.length).toBe(1);

    const payRes = await request(app)
      .post('/api/billing/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({ invoiceId, amount: 2360, paymentMode: 'UPI', transactionReference: 'UTR123456789', markJobDelivered: true })
      .expect(200);
    expect(payRes.body.data.paymentStatus).toBe('PAID');
    expect(payRes.body.data.balanceDue).toBe(0);

    // Reports overview & technician performance return 200 with real data
    const repOv = await request(app)
      .get('/api/reports/overview')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(repOv.body.data.inventory.salvageDevicesCount).toBe(1);
    expect(repOv.body.data.jobs.delivered).toBe(1);

    const repTech = await request(app)
      .get('/api/reports/technician-performance')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(repTech.body.data.length).toBeGreaterThanOrEqual(1);
    expect(repTech.body.data[0].total_minutes_logged).toBe(45);
  });

  it('allows creating, updating and toggling staff status within the tenant shop', async () => {
    const createRes = await request(app)
      .post('/api/auth/users')
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'tech_reg', fullName: 'Suresh Tech', roleId: 'ROLE_TECHNICIAN', pinCode: '4444' })
      .expect(200);
    staffUserId = createRes.body.data.id;

    await request(app)
      .put(`/api/auth/users/${staffUserId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: 'Suresh Senior Tech' })
      .expect(200);

    await request(app)
      .put(`/api/auth/users/${staffUserId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false })
      .expect(200);
  });
});
