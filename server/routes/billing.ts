import { Router } from 'express';
import { getClient } from '../db/database.ts';
import { authenticateToken } from '../middleware/auth.ts';
import { validateBody } from '../middleware/validate.ts';
import { createInvoiceSchema } from '../validation/schemas.ts';

export const billingRouter = Router();

billingRouter.use(authenticateToken);

// ── List Invoices ─────────────────────────────────────────────────
billingRouter.get('/invoices', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const client = getClient();
    const { status, limit = 50, offset = 0 } = req.query;

    let query = `
      SELECT 
        i.*,
        c.full_name as customer_name,
        c.primary_phone as customer_phone,
        j.job_number
      FROM invoices i
      JOIN customers c ON i.customer_id = c.id
      LEFT JOIN service_jobs j ON i.service_job_id = j.id
      WHERE i.shop_id = ?
    `;

    const args: (string | number)[] = [shopId];
    if (status && status !== 'ALL') {
      query += ` AND i.payment_status = ?`;
      args.push(String(status));
    }

    query += ` ORDER BY i.created_at DESC LIMIT ? OFFSET ?`;
    args.push(Number(limit), Number(offset));

    const result = await client.execute({ sql: query, args });

    res.json({ success: true, data: result.rows });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ── List Quotations (Missing Endpoint Implemented) ────────────────
billingRouter.get('/quotations', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const client = getClient();
    const { status, limit = 50, offset = 0 } = req.query;

    let query = `
      SELECT 
        q.*,
        j.job_number,
        j.reported_issue,
        c.id as customer_id,
        c.full_name as customer_name,
        c.primary_phone as customer_phone,
        u.full_name as created_by_name
      FROM quotations q
      JOIN service_jobs j ON q.job_id = j.id AND j.shop_id = q.shop_id
      JOIN customers c ON j.customer_id = c.id AND c.shop_id = q.shop_id
      LEFT JOIN users u ON q.created_by = u.id
      WHERE q.shop_id = ?
    `;

    const args: (string | number)[] = [shopId];
    if (status && status !== 'ALL') {
      query += ` AND q.status = ?`;
      args.push(String(status));
    }

    query += ` ORDER BY q.created_at DESC LIMIT ? OFFSET ?`;
    args.push(Number(limit), Number(offset));

    const result = await client.execute({ sql: query, args });

    res.json({
      success: true,
      data: result.rows.map((r) => {
        const row = r as Record<string, unknown>;
        return {
          id: row.id,
          quotationNumber: row.quotation_number,
          jobId: row.job_id,
          jobNumber: row.job_number,
          reportedIssue: row.reported_issue,
          customerId: row.customer_id,
          customerName: row.customer_name,
          customerPhone: row.customer_phone,
          partsSubtotal: Number(row.parts_subtotal || 0),
          laborSubtotal: Number(row.labor_subtotal || 0),
          discountAmount: Number(row.discount_amount || 0),
          taxAmount: Number(row.tax_amount || 0),
          totalAmount: Number(row.total_amount || 0),
          status: row.status,
          validityDays: Number(row.validity_days || 7),
          createdByName: row.created_by_name || 'Staff',
          createdAt: row.created_at,
        };
      }),
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ── Create Invoice with Multi-Tenant Integrity & GST Breakdown ────
billingRouter.post('/invoices', validateBody(createInvoiceSchema), async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const client = getClient();
    const {
      customerId,
      serviceJobId,
      isGstInvoice = true,
      customerGstin,
      items = [],
      advanceAdjusted = 0,
      payments = [],
    } = req.body;

    // Verify customer exists and belongs to current tenant shop
    const custRes = await client.execute({
      sql: `SELECT id FROM customers WHERE id = ? AND shop_id = ?`,
      args: [customerId, shopId],
    });
    if (custRes.rows.length === 0) {
      res.status(404).json({ success: false, error: 'Customer not found in current shop organization.' });
      return;
    }

    // If serviceJobId is provided, verify it belongs to current tenant shop
    if (serviceJobId) {
      const jobRes = await client.execute({
        sql: `SELECT id FROM service_jobs WHERE id = ? AND shop_id = ?`,
        args: [serviceJobId, shopId],
      });
      if (jobRes.rows.length === 0) {
        res.status(404).json({ success: false, error: 'Service job not found in current shop organization.' });
        return;
      }
    }

    // Generate Invoice Number: INV-YYYY-XXXXX atomically
    const year = new Date().getFullYear();
    const counterKey = `sequence.invoice_counter_${year}`;

    await client.execute({
      sql: `INSERT OR IGNORE INTO shop_settings (shop_id, key, value, category) VALUES (?, ?, '0', 'SEQUENCE')`,
      args: [shopId, counterKey],
    });

    const seqRes = await client.execute({
      sql: `UPDATE shop_settings 
            SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT), updated_at = CURRENT_TIMESTAMP
            WHERE shop_id = ? AND key = ?
            RETURNING value;`,
      args: [shopId, counterKey],
    });

    const nextVal = seqRes.rows.length > 0 ? Number((seqRes.rows[0] as Record<string, unknown>).value) : 1;
    const invoiceNumber = `INV-${year}-${String(nextVal).padStart(5, '0')}`;
    const invoiceId = `INV-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    let subtotalParts = 0;
    let subtotalLabor = 0;
    let totalDiscount = 0;
    let totalTax = 0;
    let grandTotal = 0;

    // Process line items
    const processedItems = items.map((item: any) => {
      const qty = Number(item.quantity) || 1;
      const unitPrice = Number(item.unitPrice) || 0;
      const discount = Number(item.discount) || 0;
      const lineSubtotal = qty * unitPrice - discount;
      const taxRate = isGstInvoice ? Number(item.taxRate || 18.0) : 0;
      const taxAmount = (lineSubtotal * taxRate) / 100;
      const total = lineSubtotal + taxAmount;

      if (item.itemType === 'LABOR') {
        subtotalLabor += lineSubtotal;
      } else {
        subtotalParts += lineSubtotal;
      }

      totalDiscount += discount;
      totalTax += taxAmount;
      grandTotal += total;

      return {
        id: `ITM-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        ...item,
        quantity: qty,
        unitPrice,
        discount,
        taxRate,
        taxAmount,
        totalAmount: total,
      };
    });

    // Indian GST Breakdown (Check shop vs customer state / GSTIN)
    const shopRes = await client.execute({
      sql: `SELECT gstin, state FROM shops WHERE id = ?`,
      args: [shopId],
    });
    const shopRow = (shopRes.rows[0] || {}) as Record<string, unknown>;
    const shopGstin = String(shopRow.gstin || '').trim();
    const shopStateCode = shopGstin ? shopGstin.slice(0, 2) : '33'; // Default Tamil Nadu (33)

    const custGstinClean = customerGstin ? String(customerGstin).trim().toUpperCase() : null;
    const custStateCode = custGstinClean ? custGstinClean.slice(0, 2) : null;

    const isInterState = Boolean(custStateCode && shopStateCode && custStateCode !== shopStateCode);

    let cgstAmount = 0.0;
    let sgstAmount = 0.0;
    let igstAmount = 0.0;

    if (isGstInvoice) {
      if (isInterState) {
        igstAmount = totalTax;
      } else {
        cgstAmount = totalTax / 2;
        sgstAmount = totalTax / 2;
      }
    }

    // Calculate Payments
    const totalPaid = payments.reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0) + Number(advanceAdjusted || 0);
    const balanceDue = Math.max(0, grandTotal - totalPaid);
    const paymentStatus = balanceDue <= 0 ? 'PAID' : totalPaid > 0 ? 'PARTIAL' : 'UNPAID';

    // 1. Insert Invoice Master
    await client.execute({
      sql: `INSERT INTO invoices (
              id, shop_id, invoice_number, invoice_type, customer_id, service_job_id,
              is_gst_invoice, customer_gstin, subtotal_parts, subtotal_labor,
              discount_amount, cgst_amount, sgst_amount, igst_amount, total_amount,
              advance_adjusted, amount_paid, balance_due, payment_status, created_by
            ) VALUES (?, ?, ?, 'SERVICE_REPAIR', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        invoiceId,
        shopId,
        invoiceNumber,
        customerId,
        serviceJobId || null,
        isGstInvoice ? 1 : 0,
        customerGstin ? customerGstin.trim().toUpperCase() : null,
        subtotalParts,
        subtotalLabor,
        totalDiscount,
        cgstAmount,
        sgstAmount,
        igstAmount,
        grandTotal,
        Number(advanceAdjusted || 0),
        totalPaid,
        balanceDue,
        paymentStatus,
        req.user!.userId,
      ],
    });

    // 2. Insert Invoice Items
    for (const itm of processedItems) {
      await client.execute({
        sql: `INSERT INTO invoice_items (
                id, shop_id, invoice_id, item_type, item_ref_id, description,
                hsn_sac_code, quantity, unit_price, discount, tax_rate, tax_amount, total_amount
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          itm.id,
          shopId,
          invoiceId,
          itm.itemType || 'SERVICE',
          itm.itemRefId || null,
          itm.description,
          itm.hsnSacCode || (itm.itemType === 'LABOR' ? '9987' : '8471'),
          itm.quantity,
          itm.unitPrice,
          itm.discount,
          itm.taxRate,
          itm.taxAmount,
          itm.totalAmount,
        ],
      });
    }

    // 3. Insert Payment Records
    for (const p of payments) {
      const receiptNum = `RCP-${year}-${Math.floor(10000 + Math.random() * 90000)}`;
      await client.execute({
        sql: `INSERT INTO payments (
                id, shop_id, receipt_number, invoice_id, service_job_id, customer_id,
                payment_type, payment_mode, transaction_reference, amount, received_by
              ) VALUES (?, ?, ?, ?, ?, ?, 'INVOICE_SETTLEMENT', ?, ?, ?, ?)`,
        args: [
          `PAY-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          shopId,
          receiptNum,
          invoiceId,
          serviceJobId || null,
          customerId,
          p.paymentMode || 'CASH',
          p.transactionRef || null,
          Number(p.amount),
          req.user!.userId,
        ],
      });
    }

    res.json({
      success: true,
      data: {
        invoiceId,
        invoiceNumber,
        totalAmount: grandTotal,
        balanceDue,
        paymentStatus,
      },
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ── Sequence Number Previews ──────────────────────────────────────
billingRouter.get('/generate-quotation-number', async (req, res) => {
  const year = new Date().getFullYear();
  const shopId = req.user!.shopId;
  const client = getClient();
  const countRes = await client.execute({ sql: `SELECT COUNT(*) as cnt FROM quotations WHERE shop_id = ?`, args: [shopId] });
  const next = Number((countRes.rows[0] as Record<string, unknown>)?.cnt || 0) + 1;
  res.json({ success: true, data: { quotationNumber: `QUO-${year}-${String(next).padStart(5, '0')}` } });
});

billingRouter.get('/generate-invoice-number', async (req, res) => {
  const year = new Date().getFullYear();
  const shopId = req.user!.shopId;
  const client = getClient();
  const countRes = await client.execute({ sql: `SELECT COUNT(*) as cnt FROM invoices WHERE shop_id = ?`, args: [shopId] });
  const next = Number((countRes.rows[0] as Record<string, unknown>)?.cnt || 0) + 1;
  res.json({ success: true, data: { invoiceNumber: `INV-${year}-${String(next).padStart(5, '0')}` } });
});

billingRouter.get('/generate-receipt-number', async (req, res) => {
  const year = new Date().getFullYear();
  const shopId = req.user!.shopId;
  const client = getClient();
  const countRes = await client.execute({ sql: `SELECT COUNT(*) as cnt FROM payments WHERE shop_id = ?`, args: [shopId] });
  const next = Number((countRes.rows[0] as Record<string, unknown>)?.cnt || 0) + 1;
  res.json({ success: true, data: { receiptNumber: `RCP-${year}-${String(next).padStart(5, '0')}` } });
});

// ── Get Single Invoice Detail ─────────────────────────────────────
billingRouter.get('/invoices/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const shopId = req.user!.shopId;
    const client = getClient();

    const invRes = await client.execute({
      sql: `SELECT i.*, c.full_name as customer_name, c.primary_phone as customer_phone,
                   c.email as customer_email, c.gstin as customer_gstin, j.job_number
            FROM invoices i
            JOIN customers c ON i.customer_id = c.id
            LEFT JOIN service_jobs j ON i.service_job_id = j.id
            WHERE i.shop_id = ? AND (i.id = ? OR i.invoice_number = ?)`,
      args: [shopId, id, id],
    });
    if (invRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }
    const invoice = invRes.rows[0] as Record<string, unknown>;
    const actualId = String(invoice.id);

    const [itemsRes, paymentsRes] = await Promise.all([
      client.execute({ sql: `SELECT * FROM invoice_items WHERE shop_id = ? AND invoice_id = ?`, args: [shopId, actualId] }),
      client.execute({ sql: `SELECT *, payment_date as created_at FROM payments WHERE shop_id = ? AND invoice_id = ? ORDER BY payment_date DESC`, args: [shopId, actualId] }),
    ]);

    res.json({
      success: true,
      data: {
        invoice,
        items: itemsRes.rows,
        payments: paymentsRes.rows,
      },
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ── Toggle GST on Invoice ─────────────────────────────────────────
billingRouter.put('/invoices/:id/gst', async (req, res) => {
  try {
    const id = String(req.params.id);
    const shopId = req.user!.shopId;
    const isGst = Boolean(req.body.isGst ?? req.body.enabled);
    const client = getClient();

    const invRes = await client.execute({
      sql: `SELECT * FROM invoices WHERE shop_id = ? AND id = ?`,
      args: [shopId, id],
    });
    if (invRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }
    const inv = invRes.rows[0] as Record<string, unknown>;
    const itemsRes = await client.execute({
      sql: `SELECT * FROM invoice_items WHERE shop_id = ? AND invoice_id = ?`,
      args: [shopId, id],
    });

    const partsSubtotal = Number(inv.subtotal_parts || 0);
    const laborSubtotal = Number(inv.subtotal_labor || 0);
    const discountAmount = Number(inv.discount_amount || 0);
    const advanceAdjusted = Number(inv.advance_adjusted || 0);
    const amountPaid = Number(inv.amount_paid || 0);

    let totalTax = 0;
    for (const row of itemsRes.rows) {
      const itm = row as Record<string, unknown>;
      const lineSub = Number(itm.quantity || 1) * Number(itm.unit_price || 0) - Number(itm.discount || 0);
      const rate = isGst ? (Number(itm.tax_rate || 0) || 18) : 0;
      const lineTax = (lineSub * rate) / 100;
      totalTax += lineTax;
      await client.execute({
        sql: `UPDATE invoice_items SET tax_rate = ?, tax_amount = ?, total_amount = ? WHERE id = ? AND shop_id = ?`,
        args: [rate, lineTax, lineSub + lineTax, String(itm.id), shopId],
      });
    }

    const cgst = isGst ? totalTax / 2 : 0;
    const sgst = isGst ? totalTax / 2 : 0;
    const totalAmount = Math.max(0, partsSubtotal + laborSubtotal - discountAmount + totalTax);
    const balanceDue = Math.max(0, totalAmount - amountPaid - advanceAdjusted);
    const paymentStatus = balanceDue <= 0 ? 'PAID' : amountPaid > 0 ? 'PARTIAL' : 'UNPAID';

    await client.execute({
      sql: `UPDATE invoices SET is_gst_invoice = ?, cgst_amount = ?, sgst_amount = ?, igst_amount = 0, total_amount = ?, balance_due = ?, payment_status = ? WHERE id = ? AND shop_id = ?`,
      args: [isGst ? 1 : 0, cgst, sgst, totalAmount, balanceDue, paymentStatus, id, shopId],
    });

    res.json({
      success: true,
      data: { partsSubtotal, laborSubtotal, totalTax, cgst, sgst, totalAmount, balanceDue },
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ── Get Single Quotation Detail ───────────────────────────────────
billingRouter.get('/quotations/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const shopId = req.user!.shopId;
    const client = getClient();

    const qRes = await client.execute({
      sql: `SELECT q.*, j.job_number, j.reported_issue, c.id as customer_id, c.full_name as customer_name, c.primary_phone as customer_phone
            FROM quotations q
            JOIN service_jobs j ON q.job_id = j.id
            JOIN customers c ON j.customer_id = c.id
            WHERE q.shop_id = ? AND (q.id = ? OR q.quotation_number = ?)`,
      args: [shopId, id, id],
    });
    if (qRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Quotation not found.' });
    }
    const quotation = qRes.rows[0] as Record<string, unknown>;
    const actualId = String(quotation.id);

    const [itemsRes, approvalRes] = await Promise.all([
      client.execute({ sql: `SELECT * FROM quotation_items WHERE shop_id = ? AND quotation_id = ?`, args: [shopId, actualId] }),
      client.execute({ sql: `SELECT * FROM quotation_approvals WHERE shop_id = ? AND quotation_id = ? ORDER BY created_at DESC LIMIT 1`, args: [shopId, actualId] }),
    ]);

    res.json({
      success: true,
      data: {
        quotation,
        items: itemsRes.rows,
        approval: approvalRes.rows[0] || null,
      },
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ── Create Quotation ──────────────────────────────────────────────
billingRouter.post('/quotations', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const client = getClient();
    const { jobId, validityDays = 7, discountAmount = 0, isGstQuotation = true, items = [] } = req.body;

    if (!jobId) {
      return res.status(400).json({ success: false, error: 'Service Job ID is required.' });
    }

    const jobRes = await client.execute({
      sql: `SELECT id FROM service_jobs WHERE shop_id = ? AND (id = ? OR job_number = ?)`,
      args: [shopId, jobId, jobId],
    });
    if (jobRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Service job not found.' });
    }
    const actualJobId = String(jobRes.rows[0].id);

    const year = new Date().getFullYear();
    const counterKey = `sequence.quotation_counter_${year}`;
    await client.execute({
      sql: `INSERT OR IGNORE INTO shop_settings (shop_id, key, value, category) VALUES (?, ?, '0', 'SEQUENCE')`,
      args: [shopId, counterKey],
    });
    const seqRes = await client.execute({
      sql: `UPDATE shop_settings SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT), updated_at = CURRENT_TIMESTAMP WHERE shop_id = ? AND key = ? RETURNING value`,
      args: [shopId, counterKey],
    });
    const nextVal = seqRes.rows.length > 0 ? Number((seqRes.rows[0] as Record<string, unknown>).value) : 1;
    const quotationNumber = `QUO-${year}-${String(nextVal).padStart(5, '0')}`;
    const quotationId = `QUO-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    let partsSubtotal = 0;
    let laborSubtotal = 0;
    let taxAmount = 0;

    const preparedItems = items.map((itm: any) => {
      const qty = Number(itm.quantity || 1);
      const unitPrice = Number(itm.unitPrice || 0);
      const lineSub = qty * unitPrice;
      const taxRate = isGstQuotation ? Number(itm.taxRate ?? 18) : 0;
      const lineTax = (lineSub * taxRate) / 100;
      if (itm.itemType === 'LABOR') laborSubtotal += lineSub;
      else partsSubtotal += lineSub;
      taxAmount += lineTax;
      return {
        id: `QITM-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        itemType: itm.itemType || 'OTHER',
        inventoryItemId: itm.inventoryItemId || null,
        description: itm.description || 'Service Item',
        quantity: qty,
        unitPrice,
        taxRate,
        totalPrice: lineSub + lineTax,
      };
    });

    const totalAmount = Math.max(0, partsSubtotal + laborSubtotal - Number(discountAmount || 0) + taxAmount);

    await client.execute({
      sql: `INSERT INTO quotations (
              id, shop_id, quotation_number, job_id, parts_subtotal, labor_subtotal,
              discount_amount, tax_amount, total_amount, status, validity_days, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`,
      args: [quotationId, shopId, quotationNumber, actualJobId, partsSubtotal, laborSubtotal, Number(discountAmount || 0), taxAmount, totalAmount, Number(validityDays || 7), req.user!.userId],
    });

    for (const pi of preparedItems) {
      await client.execute({
        sql: `INSERT INTO quotation_items (
                id, shop_id, quotation_id, item_type, inventory_item_id, description, quantity, unit_price, tax_rate, total_price
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [pi.id, shopId, quotationId, pi.itemType, pi.inventoryItemId, pi.description, pi.quantity, pi.unitPrice, pi.taxRate, pi.totalPrice],
      });
    }

    await client.execute({
      sql: `UPDATE service_jobs SET current_status = 'WAITING_FOR_CUSTOMER_APPROVAL', estimated_cost = ?, updated_at = CURRENT_TIMESTAMP WHERE shop_id = ? AND id = ? AND current_status IN ('RECEIVED','UNDER_INSPECTION','DIAGNOSIS_COMPLETED','ESTIMATE_PREPARED')`,
      args: [totalAmount, shopId, actualJobId],
    });

    res.json({ success: true, data: { quotationId, quotationNumber, totalAmount } });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ── Toggle GST on Quotation ───────────────────────────────────────
billingRouter.put('/quotations/:id/gst', async (req, res) => {
  try {
    const id = String(req.params.id);
    const shopId = req.user!.shopId;
    const isGst = Boolean(req.body.isGst ?? req.body.enabled);
    const client = getClient();

    const qRes = await client.execute({
      sql: `SELECT * FROM quotations WHERE shop_id = ? AND id = ?`,
      args: [shopId, id],
    });
    if (qRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Quotation not found.' });
    }
    const qRow = qRes.rows[0] as Record<string, unknown>;
    const itemsRes = await client.execute({
      sql: `SELECT * FROM quotation_items WHERE shop_id = ? AND quotation_id = ?`,
      args: [shopId, id],
    });

    let totalTax = 0;
    for (const r of itemsRes.rows) {
      const itm = r as Record<string, unknown>;
      const lineSub = Number(itm.quantity || 1) * Number(itm.unit_price || 0);
      const rate = isGst ? (Number(itm.tax_rate || 0) || 18) : 0;
      const lineTax = (lineSub * rate) / 100;
      totalTax += lineTax;
      await client.execute({
        sql: `UPDATE quotation_items SET tax_rate = ?, total_price = ? WHERE id = ? AND shop_id = ?`,
        args: [rate, lineSub + lineTax, String(itm.id), shopId],
      });
    }

    const partsSubtotal = Number(qRow.parts_subtotal || 0);
    const laborSubtotal = Number(qRow.labor_subtotal || 0);
    const grandTotal = Math.max(0, partsSubtotal + laborSubtotal - Number(qRow.discount_amount || 0) + totalTax);

    await client.execute({
      sql: `UPDATE quotations SET tax_amount = ?, total_amount = ? WHERE id = ? AND shop_id = ?`,
      args: [totalTax, grandTotal, id, shopId],
    });

    res.json({ success: true, data: { partsSubtotal, laborSubtotal, totalTax, grandTotal } });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ── Record Customer Quotation Approval / Rejection ────────────────
billingRouter.post('/quotations/:id/approve', async (req, res) => {
  try {
    const id = String(req.params.id);
    const shopId = req.user!.shopId;
    const {
      approvalStatus = 'APPROVED',
      approvedAmount,
      approvalMethod = 'PHONE_CALL',
      customerContactUsed = '',
      notes,
    } = req.body;
    const client = getClient();

    const qRes = await client.execute({
      sql: `SELECT * FROM quotations WHERE shop_id = ? AND id = ?`,
      args: [shopId, id],
    });
    if (qRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Quotation not found.' });
    }
    const qRow = qRes.rows[0] as Record<string, unknown>;
    const approvalId = `QAPR-${Date.now()}`;
    const finalStatus = approvalStatus === 'REJECTED' ? 'REJECTED' : approvalStatus === 'PARTIAL_APPROVAL' ? 'PARTIAL_APPROVAL' : 'APPROVED';

    await client.execute({
      sql: `INSERT INTO quotation_approvals (
              id, shop_id, quotation_id, job_id, approved_amount, approval_status,
              approval_method, customer_contact_used, recorded_by_user_id, approval_timestamp, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
      args: [
        approvalId,
        shopId,
        id,
        String(qRow.job_id),
        Number(approvedAmount ?? qRow.total_amount ?? 0),
        finalStatus,
        approvalMethod,
        customerContactUsed || 'Registered Phone',
        req.user!.userId,
        notes || null,
      ],
    });

    await client.execute({
      sql: `UPDATE quotations SET status = ? WHERE id = ? AND shop_id = ?`,
      args: [finalStatus, id, shopId],
    });

    if (finalStatus === 'APPROVED' || finalStatus === 'PARTIAL_APPROVAL') {
      await client.execute({
        sql: `UPDATE service_jobs SET current_status = 'APPROVED', updated_at = CURRENT_TIMESTAMP WHERE shop_id = ? AND id = ? AND current_status IN ('ESTIMATE_PREPARED','WAITING_FOR_CUSTOMER_APPROVAL','DIAGNOSIS_COMPLETED')`,
        args: [shopId, String(qRow.job_id)],
      });
    } else if (finalStatus === 'REJECTED') {
      await client.execute({
        sql: `UPDATE service_jobs SET current_status = 'CUSTOMER_DECLINED', updated_at = CURRENT_TIMESTAMP WHERE shop_id = ? AND id = ?`,
        args: [shopId, String(qRow.job_id)],
      });
    }

    res.json({ success: true, data: { approvalId, status: finalStatus } });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ── Record Invoice Payment Receipt ────────────────────────────────
billingRouter.post('/payments', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const {
      invoiceId,
      amount,
      paymentMode = 'CASH',
      paymentType = 'INVOICE_SETTLEMENT',
      transactionReference,
      markJobDelivered = false,
    } = req.body;
    const client = getClient();

    if (!invoiceId || Number(amount) <= 0) {
      return res.status(400).json({ success: false, error: 'Valid invoiceId and positive payment amount required.' });
    }

    const invRes = await client.execute({
      sql: `SELECT * FROM invoices WHERE shop_id = ? AND id = ?`,
      args: [shopId, invoiceId],
    });
    if (invRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }
    const inv = invRes.rows[0] as Record<string, unknown>;
    const payAmt = Number(amount);
    const newPaid = Number(inv.amount_paid || 0) + payAmt;
    const totalAmount = Number(inv.total_amount || 0);
    const advanceAdjusted = Number(inv.advance_adjusted || 0);
    const newBalanceDue = Math.max(0, totalAmount - newPaid - advanceAdjusted);
    const newStatus = newBalanceDue <= 0 ? 'PAID' : newPaid > 0 ? 'PARTIAL' : 'UNPAID';

    const year = new Date().getFullYear();
    const receiptNumber = `RCP-${year}-${Math.floor(10000 + Math.random() * 90000)}`;

    await client.execute({
      sql: `INSERT INTO payments (
              id, shop_id, receipt_number, invoice_id, service_job_id, customer_id,
              payment_type, payment_mode, transaction_reference, amount, received_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        `PAY-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        shopId,
        receiptNumber,
        invoiceId,
        inv.service_job_id || null,
        String(inv.customer_id),
        paymentType,
        paymentMode,
        transactionReference || null,
        payAmt,
        req.user!.userId,
      ],
    });

    await client.execute({
      sql: `UPDATE invoices SET amount_paid = ?, balance_due = ?, payment_status = ? WHERE id = ? AND shop_id = ?`,
      args: [newPaid, newBalanceDue, newStatus, invoiceId, shopId],
    });

    if (markJobDelivered && inv.service_job_id) {
      await client.execute({
        sql: `UPDATE service_jobs SET current_status = 'DELIVERED', actual_delivery_date = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND shop_id = ?`,
        args: [String(inv.service_job_id), shopId],
      });
    }

    res.json({
      success: true,
      data: {
        receiptNumber,
        amountPaid: newPaid,
        balanceDue: newBalanceDue,
        paymentStatus: newStatus,
      },
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
