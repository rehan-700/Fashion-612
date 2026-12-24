import * as XLSX from 'xlsx';
import { Order, OrderFinancial, Product, ProductCost, UserProfile } from '../types';
import { formatOrderDate } from '../services/store';
import { sanitizeSpreadsheetCell } from './commerce';

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function safe(v: string | undefined | null): string {
  return sanitizeSpreadsheetCell(v || '');
}

function buildCustomerRows(users: UserProfile[]) {
  return users.map((u) => ({
    'Full Name': safe(u.displayName),
    Email: safe(u.email),
    'Mobile No.': safe(u.phone),
    'Full Address': safe(u.address),
    City: safe(u.city),
    State: safe(u.state),
    'PIN Code': safe(u.pincode),
    'Terms Accepted': u.termsAccepted ? 'Yes' : 'No',
    'Terms Accepted Date': u.termsAcceptedAt ? formatOrderDate(u.termsAcceptedAt) : '',
    'Registered Date': formatOrderDate(u.createdAt),
    'User ID': safe(u.userId),
  }));
}

function buildOrderRows(
  orders: Order[],
  financials: Record<string, OrderFinancial>,
  costs: Record<string, ProductCost>
) {
  return orders.map((o) => {
    const fin = financials[o.id];
    const itemsList = Array.isArray(o.items) ? o.items : [];
    const estCost = itemsList.reduce(
      (cs, item) => cs + (costs[item.productId]?.costPrice ?? 0) * item.quantity,
      0
    );
    const costTotal = fin?.costTotal ?? estCost;
    const netProfit = fin?.netProfit ?? o.total - o.shippingFee - costTotal;
    return {
      'Order ID': safe(o.orderNumber),
      Date: formatOrderDate(o.createdAt),
      Status: safe(o.status),
      'Customer Name': safe(o.customerName),
      Email: safe(o.customerEmail),
      'Mobile No.': safe(o.phone),
      'Full Address': safe(o.address),
      City: safe(o.city),
      State: safe(o.state),
      'PIN Code': safe(o.pincode),
      Items: safe(
        itemsList
          .map((i) => `${i.name} (${i.size}) x${i.quantity}`)
          .join(' | ')
      ),
      'Payment Method': safe(o.paymentMethod),
      'Payment Ref': safe(o.paymentRef),
      Coupon: safe(o.couponCode),
      'Subtotal (₹)': o.subtotal,
      'Discount (₹)': o.discount,
      'Shipping (₹)': o.shippingFee,
      'Total (₹)': o.total,
      'Private Cost (₹)': costTotal,
      'Net Profit (₹)': netProfit,
      Courier: safe(o.courierName),
      'Tracking / AWB': safe(o.trackingId),
      'Terms Accepted': o.termsAccepted ? 'Yes' : 'No',
      'Internal Note': safe(fin?.internalNote),
    };
  });
}

function buildProductRows(products: Product[], costs: Record<string, ProductCost>) {
  return products.map((p) => {
    const cost = costs[p.id]?.costPrice ?? 0;
    const sizesList = Array.isArray(p.sizes) ? p.sizes : [];
    return {
      SKU: safe(p.sku),
      Name: safe(p.name),
      Category: safe(p.category),
      'Selling Price (₹)': p.price,
      'MRP (₹)': p.mrp,
      'Private Cost (₹)': cost,
      'Profit Per Unit (₹)': p.price - cost,
      Stock: p.stock,
      Sizes: safe(sizesList.join(', ')),
      Fabric: safe(p.fabric),
      Color: safe(p.color),
      Status: p.active ? 'Live' : 'Hidden',
    };
  });
}

export function exportCustomersToExcel(users: UserProfile[]): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(buildCustomerRows(users));
  XLSX.utils.book_append_sheet(wb, ws, 'Customers');
  XLSX.writeFile(wb, `Fashion612-Customers-${todayStamp()}.xlsx`);
}

export function exportOrdersToExcel(
  orders: Order[],
  financials: Record<string, OrderFinancial>,
  costs: Record<string, ProductCost>
): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(buildOrderRows(orders, financials, costs));
  XLSX.utils.book_append_sheet(wb, ws, 'Orders');
  XLSX.writeFile(wb, `Fashion612-Orders-${todayStamp()}.xlsx`);
}

export function exportFullReportToExcel(
  users: UserProfile[],
  orders: Order[],
  products: Product[],
  financials: Record<string, OrderFinancial>,
  costs: Record<string, ProductCost>
): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buildCustomerRows(users)), 'Customers');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildOrderRows(orders, financials, costs)),
    'Orders'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildProductRows(products, costs)),
    'Products & Margins'
  );
  XLSX.writeFile(wb, `Fashion612-Full-Report-${todayStamp()}.xlsx`);
}
