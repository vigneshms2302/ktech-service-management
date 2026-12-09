import { Router } from 'express';
import { getClient } from '../db/database.ts';
import { authenticateToken } from '../middleware/auth.ts';

export const inventoryRouter = Router();

inventoryRouter.use(authenticateToken);

const DEFAULT_CATEGORIES = [
  { name: 'Screens & Displays', code: 'DSP', description: 'LCD, OLED & Laptop display panels' },
  { name: 'Motherboard & ICs', code: 'IC', description: 'Charging ICs, MOSFETs, BIOS & board components' },
  { name: 'Batteries & Chargers', code: 'PWR', description: 'Laptop/mobile batteries, adapters & DC jacks' },
  { name: 'RAM & SSD Storage', code: 'MEM', description: 'DDR4/DDR5 RAM, NVMe & SATA SSDs' },
  { name: 'Keyboards & Touchpads', code: 'KBD', description: 'Internal keyboards, trackpads & palmrests' },
  { name: 'General Spares', code: 'GEN', description: 'Thermal paste, screws, cables & consumables' },
];

async function ensureShopInventoryDefaults(shopId: string): Promise<void> {
  const client = getClient();
  const catCountRes = await client.execute({
    sql: `SELECT COUNT(*) as cnt FROM inventory_categories WHERE shop_id = ?`,
    args: [shopId],
  });
  if (Number((catCountRes.rows[0] as Record<string, unknown>)?.cnt || 0) === 0) {
    for (const c of DEFAULT_CATEGORIES) {
      await client.execute({
        sql: `INSERT OR IGNORE INTO inventory_categories (id, shop_id, name, code, description) VALUES (?, ?, ?, ?, ?)`,
        args: [`CAT-${shopId}-${c.code}`, shopId, c.name, c.code, c.description],
      });
    }
  }

  const locCountRes = await client.execute({
    sql: `SELECT COUNT(*) as cnt FROM inventory_locations WHERE shop_id = ?`,
    args: [shopId],
  });
  if (Number((locCountRes.rows[0] as Record<string, unknown>)?.cnt || 0) === 0) {
    await client.execute({
      sql: `INSERT OR IGNORE INTO inventory_locations (id, shop_id, name, description) VALUES (?, ?, 'Main Parts Store', 'Primary workshop storage rack')`,
      args: [`LOC-${shopId}-MAIN`, shopId],
    });
  }
}

// Generate Next Unique SKU
inventoryRouter.get('/generate-sku', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const prefix = req.query.categoryCode ? String(req.query.categoryCode).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) : 'PART';
    const client = getClient();
    const countRes = await client.execute({
      sql: `SELECT COUNT(*) as cnt FROM inventory_items WHERE shop_id = ?`,
      args: [shopId],
    });
    const seq = Number((countRes.rows[0] as Record<string, unknown>)?.cnt || 0) + 1;
    const sku = `SKU-${prefix}-${String(seq).padStart(4, '0')}`;
    res.json({ success: true, data: { sku } });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// List & Auto-Seed Categories
inventoryRouter.get('/categories', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    await ensureShopInventoryDefaults(shopId);
    const client = getClient();
    const result = await client.execute({
      sql: `SELECT id, name, code, description FROM inventory_categories WHERE shop_id = ? ORDER BY name ASC`,
      args: [shopId],
    });
    res.json({ success: true, data: result.rows });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

inventoryRouter.post('/categories', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const { name, code, description } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, error: 'Category name is required.' });
    }
    const cleanName = String(name).trim();
    const cleanCode = (code ? String(code) : cleanName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'CUST').toUpperCase();
    const id = `CAT-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const client = getClient();
    await client.execute({
      sql: `INSERT INTO inventory_categories (id, shop_id, name, code, description) VALUES (?, ?, ?, ?, ?)`,
      args: [id, shopId, cleanName, cleanCode, description || null],
    });
    res.json({ success: true, data: { id, name: cleanName, code: cleanCode } });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// List Locations
inventoryRouter.get('/locations', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    await ensureShopInventoryDefaults(shopId);
    const client = getClient();
    const result = await client.execute({
      sql: `SELECT id, name, description FROM inventory_locations WHERE shop_id = ? ORDER BY name ASC`,
      args: [shopId],
    });
    res.json({ success: true, data: result.rows });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// List & Create Suppliers
inventoryRouter.get('/suppliers', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const client = getClient();
    const result = await client.execute({
      sql: `SELECT s.*, (SELECT COUNT(*) FROM inventory_items i WHERE i.supplier_id = s.id AND i.shop_id = s.shop_id) as item_count
            FROM suppliers s WHERE s.shop_id = ? ORDER BY s.company_name ASC`,
      args: [shopId],
    });
    res.json({ success: true, data: result.rows });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

inventoryRouter.post('/suppliers', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const { companyName, contactPerson, phone, email, gstin, address } = req.body;
    if (!companyName || !String(companyName).trim()) {
      return res.status(400).json({ success: false, error: 'Supplier company name is required.' });
    }
    const supplierId = `SUP-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const client = getClient();
    await client.execute({
      sql: `INSERT INTO suppliers (id, shop_id, company_name, contact_person, phone, email, gstin, address)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [supplierId, shopId, String(companyName).trim(), contactPerson || null, phone || null, email || null, gstin || null, address || null],
    });
    res.json({ success: true, data: { supplierId } });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// List Inventory Items (with low-stock alerts)
inventoryRouter.get('/items', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const client = getClient();
    const { lowStockOnly, search, categoryId, itemType } = req.query;

    let query = `
      SELECT 
        i.*,
        c.name as category_name,
        c.code as category_code,
        l.name as location_name,
        s.company_name as supplier_name,
        sd.salvage_code
      FROM inventory_items i
      LEFT JOIN inventory_categories c ON i.category_id = c.id
      LEFT JOIN inventory_locations l ON i.location_id = l.id
      LEFT JOIN suppliers s ON i.supplier_id = s.id
      LEFT JOIN salvage_devices sd ON i.salvage_source_id = sd.id
      WHERE i.shop_id = ?
    `;

    const args: (string | number)[] = [shopId];

    if (lowStockOnly === 'true') {
      query += ` AND i.quantity_on_hand <= i.min_reorder_level`;
    }
    if (categoryId && categoryId !== 'ALL') {
      query += ` AND i.category_id = ?`;
      args.push(String(categoryId));
    }
    if (itemType && itemType !== 'ALL') {
      query += ` AND i.item_type = ?`;
      args.push(String(itemType));
    }

    if (search) {
      const q = `%${String(search).trim()}%`;
      query += ` AND (i.name LIKE ? OR i.sku LIKE ? OR i.serial_number LIKE ?)`;
      args.push(q, q, q);
    }

    query += ` ORDER BY i.created_at DESC, i.name ASC`;
    const result = await client.execute({ sql: query, args });

    res.json({
      success: true,
      data: result.rows.map((r) => {
        const row = r as Record<string, unknown>;
        const qty = Number(row.quantity_on_hand || 0);
        const minLvl = Number(row.min_reorder_level || 2);
        return {
          ...row,
          categoryId: row.category_id,
          categoryName: row.category_name || 'General',
          categoryCode: row.category_code || 'GEN',
          itemType: row.item_type,
          serialNumber: row.serial_number,
          costPrice: Number(row.cost_price || 0),
          sellingPrice: Number(row.selling_price || 0),
          hsnCode: row.hsn_code,
          taxRate: Number(row.tax_rate || 18),
          quantityOnHand: qty,
          minReorderLevel: minLvl,
          locationId: row.location_id,
          locationName: row.location_name,
          supplierId: row.supplier_id,
          supplierName: row.supplier_name,
          salvageSourceId: row.salvage_source_id,
          salvageCode: row.salvage_code,
          warrantyMonths: Number(row.warranty_months || 0),
          isLowStock: qty <= minLvl,
          createdAt: row.created_at,
        };
      }),
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Get Single Inventory Item & Stock Ledger
inventoryRouter.get('/items/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const shopId = req.user!.shopId;
    const client = getClient();

    const itemRes = await client.execute({
      sql: `SELECT i.*, c.name as category_name, c.code as category_code
            FROM inventory_items i
            LEFT JOIN inventory_categories c ON i.category_id = c.id
            WHERE i.shop_id = ? AND i.id = ?`,
      args: [shopId, id],
    });
    if (itemRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Inventory item not found.' });
    }

    const txRes = await client.execute({
      sql: `SELECT t.*, COALESCE(u.full_name, 'System') as created_by_name
            FROM inventory_transactions t
            LEFT JOIN users u ON t.created_by = u.id
            WHERE t.shop_id = ? AND t.item_id = ?
            ORDER BY t.created_at DESC`,
      args: [shopId, id],
    });

    res.json({
      success: true,
      data: {
        item: itemRes.rows[0],
        transactions: txRes.rows.map((r) => {
          const row = r as Record<string, unknown>;
          return {
            id: row.id,
            transactionType: row.transaction_type,
            quantityDelta: Number(row.quantity_delta || 0),
            balanceAfter: Number(row.balance_after || 0),
            referenceType: row.reference_type,
            referenceId: row.reference_id,
            notes: row.notes,
            createdByName: row.created_by_name,
            createdAt: row.created_at,
          };
        }),
      },
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Create Inventory Item
inventoryRouter.post('/items', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const client = getClient();
    const {
      sku,
      name,
      categoryId,
      customCategoryName,
      itemType = 'PART',
      serialNumber,
      costPrice = 0,
      sellingPrice = 0,
      hsnCode = '8471',
      taxRate = 18.0,
      quantityOnHand,
      initialQuantity,
      minReorderLevel = 2,
      locationId,
      supplierId,
      salvageSourceId,
      warrantyMonths = 0,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, error: 'Item name / description is required.' });
    }

    const qty = Number(quantityOnHand ?? initialQuantity ?? 1);
    const itemId = `INV-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const finalSku = sku && String(sku).trim() ? String(sku).trim().toUpperCase() : `SKU-${Date.now().toString().slice(-6)}`;

    // Verify SKU uniqueness in current shop
    const dupSku = await client.execute({
      sql: `SELECT id, name FROM inventory_items WHERE shop_id = ? AND UPPER(sku) = ? LIMIT 1`,
      args: [shopId, finalSku],
    });
    if (dupSku.rows.length > 0) {
      return res.status(409).json({
        success: false,
        field: 'sku',
        error: `SKU code "${finalSku}" is already in use by item "${dupSku.rows[0].name}". Please use a unique SKU.`,
      });
    }

    // Ensure category exists or create default / custom category
    let catId = categoryId && categoryId !== 'OTHER' ? String(categoryId) : '';
    if (!catId && customCategoryName && String(customCategoryName).trim()) {
      const catName = String(customCategoryName).trim();
      const code = (catName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'CUST').toUpperCase() + Math.floor(Math.random() * 90 + 10);
      catId = `CAT-${Date.now()}`;
      await client.execute({
        sql: `INSERT INTO inventory_categories (id, shop_id, name, code) VALUES (?, ?, ?, ?)`,
        args: [catId, shopId, catName, code],
      });
    }
    if (!catId) {
      await ensureShopInventoryDefaults(shopId);
      const catRes = await client.execute({
        sql: `SELECT id FROM inventory_categories WHERE shop_id = ? LIMIT 1`,
        args: [shopId],
      });
      catId = String(catRes.rows[0].id);
    }

    await client.execute({
      sql: `INSERT INTO inventory_items (
              id, shop_id, sku, name, category_id, item_type, serial_number,
              cost_price, selling_price, hsn_code, tax_rate, quantity_on_hand,
              min_reorder_level, location_id, supplier_id, salvage_source_id, warranty_months
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        itemId,
        shopId,
        finalSku,
        String(name).trim(),
        catId,
        itemType,
        serialNumber ? String(serialNumber).trim() : null,
        Number(costPrice || 0),
        Number(sellingPrice || 0),
        hsnCode || '8471',
        Number(taxRate ?? 18.0),
        qty,
        Number(minReorderLevel ?? 2),
        locationId || null,
        supplierId || null,
        salvageSourceId || null,
        Number(warrantyMonths || 0),
      ],
    });

    await client.execute({
      sql: `INSERT INTO inventory_transactions (
              id, shop_id, item_id, transaction_type, quantity_delta, balance_after, reference_type, notes, created_by
            ) VALUES (?, ?, ?, 'INITIAL_STOCK', ?, ?, 'MANUAL', 'Initial stock creation', ?)`,
      args: [`ITX-${Date.now()}`, shopId, itemId, qty, qty, req.user!.userId],
    });

    res.json({
      success: true,
      data: {
        id: itemId,
        itemId,
        sku: finalSku,
        quantityOnHand: qty,
        sellingPrice: Number(sellingPrice || 0),
      },
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// List Salvage Devices
inventoryRouter.get('/salvage', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const client = getClient();
    const result = await client.execute({
      sql: `SELECT
              sd.*,
              COALESCE(u.full_name, 'Workshop Staff') as dismantled_by_name,
              j.job_number as original_job_number,
              c.full_name as original_customer_name,
              (SELECT COUNT(*) FROM salvage_parts sp WHERE sp.salvage_device_id = sd.id AND sp.shop_id = sd.shop_id) as harvested_parts_count,
              (SELECT COALESCE(SUM(sp.estimated_value), 0) FROM salvage_parts sp WHERE sp.salvage_device_id = sd.id AND sp.shop_id = sd.shop_id) as total_harvested_value
            FROM salvage_devices sd
            LEFT JOIN users u ON sd.dismantled_by = u.id
            LEFT JOIN service_jobs j ON sd.original_service_job_id = j.id
            LEFT JOIN customers c ON j.customer_id = c.id
            WHERE sd.shop_id = ?
            ORDER BY sd.created_at DESC`,
      args: [shopId],
    });
    res.json({ success: true, data: result.rows });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Get Salvage Device & Harvested Parts
inventoryRouter.get('/salvage/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const shopId = req.user!.shopId;
    const client = getClient();
    const devRes = await client.execute({
      sql: `SELECT * FROM salvage_devices WHERE shop_id = ? AND id = ?`,
      args: [shopId, id],
    });
    if (devRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Salvage device not found.' });
    }
    const partsRes = await client.execute({
      sql: `SELECT * FROM salvage_parts WHERE shop_id = ? AND salvage_device_id = ? ORDER BY created_at DESC`,
      args: [shopId, id],
    });
    res.json({
      success: true,
      data: {
        device: devRes.rows[0],
        harvestedParts: partsRes.rows,
      },
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Salvage Harvesting: Convert Dead Device to Salvage Unit and optionally Harvest Parts
inventoryRouter.post('/salvage', async (req, res) => {
  try {
    const shopId = req.user!.shopId;
    const client = getClient();
    const {
      originalJobId,
      originalServiceJobId,
      equipmentType,
      brand,
      modelName,
      serialNumber,
      acquisitionType = 'CUSTOMER_SCRAP_DONATION',
      acquisitionCost = 0,
      notes,
      harvestedParts = [],
    } = req.body;

    const countRes = await client.execute({
      sql: `SELECT COUNT(*) as count FROM salvage_devices WHERE shop_id = ?`,
      args: [shopId],
    });
    const nextNum = Number((countRes.rows[0] as Record<string, unknown>).count) + 1;
    const salvageCode = `SALV-${String(nextNum).padStart(5, '0')}`;
    const salvageId = `SLV-${Date.now()}`;

    await client.execute({
      sql: `INSERT INTO salvage_devices (
              id, shop_id, salvage_code, original_service_job_id, equipment_type,
              brand, model_name, serial_number, acquisition_type, acquisition_cost, dismantled_by, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        salvageId,
        shopId,
        salvageCode,
        originalServiceJobId || originalJobId || null,
        equipmentType || 'LAPTOP',
        brand || 'Unknown',
        modelName || 'Donor Unit',
        serialNumber || null,
        acquisitionType,
        Number(acquisitionCost || 0),
        req.user!.userId,
        notes || null,
      ],
    });

    for (const p of harvestedParts) {
      const partItemId = `HARV-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const partSku = `SP-${salvageCode}-${Math.floor(100 + Math.random() * 900)}`;

      const catRes = await client.execute({
        sql: `SELECT id FROM inventory_categories WHERE shop_id = ? AND code = 'SALVAGE'`,
        args: [shopId],
      });
      let catId = catRes.rows[0]?.id as string;
      if (!catId) {
        catId = `CAT-SALV-${Date.now()}`;
        await client.execute({
          sql: `INSERT INTO inventory_categories (id, shop_id, name, code) VALUES (?, ?, 'Salvaged OEM Spares', 'SALVAGE')`,
          args: [catId, shopId],
        });
      }

      await client.execute({
        sql: `INSERT INTO inventory_items (
                id, shop_id, sku, name, category_id, item_type, cost_price,
                selling_price, quantity_on_hand, salvage_source_id
              ) VALUES (?, ?, ?, ?, ?, 'SALVAGED_PART', ?, ?, 1, ?)`,
        args: [
          partItemId,
          shopId,
          partSku,
          `${p.partName} (${brand} ${modelName} Harvested)`,
          catId,
          Number(p.estimatedValue || 0),
          Number(p.sellingPrice || 0),
          salvageId,
        ],
      });

      await client.execute({
        sql: `INSERT INTO salvage_parts (
                id, shop_id, salvage_device_id, inventory_item_id, part_name, serial_number, tested_condition, estimated_value
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          `SPART-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          shopId,
          salvageId,
          partItemId,
          p.partName,
          p.serialNumber || null,
          p.testedCondition || 'GRADE_A_WORKING',
          Number(p.estimatedValue || 0),
        ],
      });
    }

    res.json({ success: true, data: { salvageId, salvageCode, partsHarvestedCount: harvestedParts.length } });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// Harvest Components from an Existing Salvage Device
inventoryRouter.post('/salvage/:id/harvest', async (req, res) => {
  try {
    const salvageDeviceId = String(req.params.id);
    const shopId = req.user!.shopId;
    const { harvestedParts = [] } = req.body;
    const client = getClient();

    const devRes = await client.execute({
      sql: `SELECT * FROM salvage_devices WHERE shop_id = ? AND id = ?`,
      args: [shopId, salvageDeviceId],
    });
    if (devRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Salvage donor unit not found.' });
    }
    const dev = devRes.rows[0] as Record<string, unknown>;
    const createdItemIds: string[] = [];

    await ensureShopInventoryDefaults(shopId);
    const fallbackCatRes = await client.execute({
      sql: `SELECT id FROM inventory_categories WHERE shop_id = ? LIMIT 1`,
      args: [shopId],
    });
    const fallbackCatId = String(fallbackCatRes.rows[0].id);

    for (const p of harvestedParts) {
      const partItemId = `HARV-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const partSku = `SP-${dev.salvage_code}-${Math.floor(100 + Math.random() * 900)}`;
      const catId = p.categoryId || fallbackCatId;

      await client.execute({
        sql: `INSERT INTO inventory_items (
                id, shop_id, sku, name, category_id, item_type, serial_number,
                cost_price, selling_price, quantity_on_hand, location_id, salvage_source_id
              ) VALUES (?, ?, ?, ?, ?, 'SALVAGED_PART', ?, ?, ?, 1, ?, ?)`,
        args: [
          partItemId,
          shopId,
          partSku,
          `${p.partName} (${dev.brand} ${dev.model_name})`,
          catId,
          p.serialNumber || null,
          Number(p.estimatedValue || 0),
          Number(p.sellingPrice || p.estimatedValue || 0),
          p.locationId || null,
          salvageDeviceId,
        ],
      });

      await client.execute({
        sql: `INSERT INTO salvage_parts (
                id, shop_id, salvage_device_id, inventory_item_id, part_name, serial_number, tested_condition, estimated_value
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          `SPART-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          shopId,
          salvageDeviceId,
          partItemId,
          p.partName,
          p.serialNumber || null,
          p.testedCondition || 'GRADE_A_WORKING',
          Number(p.estimatedValue || 0),
        ],
      });

      createdItemIds.push(partItemId);
    }

    res.json({
      success: true,
      data: {
        salvageId: salvageDeviceId,
        harvestedCount: createdItemIds.length,
        createdItemIds,
      },
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ── Update Inventory Item (Stock Adjustments, Pricing, Metadata) ───
inventoryRouter.put('/items/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const shopId = req.user!.shopId;
    const client = getClient();

    const existingRes = await client.execute({
      sql: `SELECT * FROM inventory_items WHERE shop_id = ? AND id = ?`,
      args: [shopId, id],
    });

    if (existingRes.rows.length === 0) {
      res.status(404).json({ success: false, error: 'Inventory item not found in current shop organization.' });
      return;
    }

    const currentItem = existingRes.rows[0] as Record<string, unknown>;
    const previousQuantity = Number(currentItem.quantity_on_hand || 0);

    const {
      name,
      costPrice,
      sellingPrice,
      quantityOnHand,
      quantityDelta,
      transactionType = 'ADJUSTMENT',
      referenceType = 'MANUAL',
      referenceId,
      notes,
      reason,
      minReorderLevel,
      locationId,
      supplierId,
      serialNumber,
    } = req.body;

    // Handle delta-based stock adjustment cleanly
    if (quantityDelta !== undefined && Number(quantityDelta) !== 0) {
      const delta = Number(quantityDelta);
      const newQuantity = Math.max(0, previousQuantity + delta);
      await client.execute({
        sql: `UPDATE inventory_items SET quantity_on_hand = ? WHERE shop_id = ? AND id = ?`,
        args: [newQuantity, shopId, id],
      });
      await client.execute({
        sql: `INSERT INTO inventory_transactions (
                id, shop_id, item_id, transaction_type, quantity_delta, balance_after, reference_type, reference_id, notes, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          `ITX-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          shopId,
          id,
          transactionType,
          delta,
          newQuantity,
          referenceType,
          referenceId || null,
          notes || reason || 'Manual stock adjustment',
          req.user!.userId,
        ],
      });

      return res.json({
        success: true,
        data: {
          itemId: id,
          previousQuantity,
          newQuantity,
          delta,
        },
        message: 'Stock quantity adjusted successfully.',
      });
    }

    const updates: string[] = [];
    const args: (string | number | null)[] = [];

    if (name !== undefined) {
      updates.push('name = ?');
      args.push(String(name).trim());
    }
    if (costPrice !== undefined) {
      updates.push('cost_price = ?');
      args.push(Number(costPrice));
    }
    if (sellingPrice !== undefined) {
      updates.push('selling_price = ?');
      args.push(Number(sellingPrice));
    }
    if (quantityOnHand !== undefined) {
      updates.push('quantity_on_hand = ?');
      args.push(Number(quantityOnHand));
    }
    if (minReorderLevel !== undefined) {
      updates.push('min_reorder_level = ?');
      args.push(Number(minReorderLevel));
    }
    if (locationId !== undefined) {
      updates.push('location_id = ?');
      args.push(locationId || null);
    }
    if (supplierId !== undefined) {
      updates.push('supplier_id = ?');
      args.push(supplierId || null);
    }
    if (serialNumber !== undefined) {
      updates.push('serial_number = ?');
      args.push(serialNumber ? String(serialNumber).trim() : null);
    }

    if (updates.length > 0) {
      args.push(shopId, id);
      await client.execute({
        sql: `UPDATE inventory_items SET ${updates.join(', ')} WHERE shop_id = ? AND id = ?`,
        args,
      });
    }

    const updated = await client.execute({
      sql: `SELECT * FROM inventory_items WHERE shop_id = ? AND id = ?`,
      args: [shopId, id],
    });

    res.json({
      success: true,
      data: updated.rows[0],
      message: 'Inventory item updated successfully.',
    });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});
