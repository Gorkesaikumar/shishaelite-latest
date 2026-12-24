"""
Decimal-safe financial calculation engine and Indian currency words converter.
Zero floating-point arithmetic is used anywhere in this module.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Iterable

TWO_PLACES = Decimal("0.01")
ZERO = Decimal("0.00")
HUNDRED = Decimal("100")


def to_decimal(value, default: Decimal = ZERO) -> Decimal:
    """Safely convert input to Decimal quantized to 2 decimal places."""
    if value is None or value == "":
        return default
    try:
        return Decimal(str(value).strip()).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError, TypeError):
        return default


def q2(value: Decimal) -> Decimal:
    return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


# ---------------------------------------------------------------------------
# Indian Currency Amount in Words (pure Python, no external API)
# ---------------------------------------------------------------------------

_ONES = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
]
_TENS = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
]


def _two_digits_to_words(n: int) -> str:
    if n < 20:
        return _ONES[n]
    tens, ones = divmod(n, 10)
    return f"{_TENS[tens]}-{_ONES[ones]}" if ones else _TENS[tens]


def _integer_to_indian_words(n: int) -> str:
    if n == 0:
        return "Zero"

    parts: list[str] = []
    crore, n = divmod(n, 10_000_000)
    if crore:
        parts.append(f"{_integer_to_indian_words(crore)} Crore")

    lakh, n = divmod(n, 100_000)
    if lakh:
        parts.append(f"{_two_digits_to_words(lakh)} Lakh")

    thousand, n = divmod(n, 1_000)
    if thousand:
        parts.append(f"{_two_digits_to_words(thousand)} Thousand")

    hundred, n = divmod(n, 100)
    if hundred:
        parts.append(f"{_ONES[hundred]} Hundred")

    if n:
        parts.append(_two_digits_to_words(n))

    return " ".join(parts)


def amount_to_indian_words(amount: Decimal | str | int, currency: str = "INR") -> str:
    """
    Convert a monetary amount into Indian numbering words.
    Examples:
        64000.00  -> "Rupees Sixty-Four Thousand Only."
        25333.33  -> "Rupees Twenty-Five Thousand Three Hundred Thirty-Three and Thirty-Three Paise Only."
        0.00      -> "Rupees Zero Only."
    """
    val = to_decimal(amount, ZERO)
    if val < ZERO:
        prefix = "Minus "
        val = abs(val)
    else:
        prefix = ""

    rupees = int(val)
    paise = int(((val - Decimal(rupees)) * HUNDRED).quantize(Decimal("1"), rounding=ROUND_HALF_UP))

    if paise >= 100:
        rupees += 1
        paise -= 100

    major_unit = "Rupees" if currency.upper() == "INR" else currency.upper()
    minor_unit = "Paise" if currency.upper() == "INR" else "Cents"

    words = f"{prefix}{major_unit} {_integer_to_indian_words(rupees)}"
    if paise > 0:
        words += f" and {_two_digits_to_words(paise)} {minor_unit}"
    return f"{words} Only."


# ---------------------------------------------------------------------------
# Financial Calculation Engine
# ---------------------------------------------------------------------------

@dataclass
class ComputedLineItem:
    sort_order: int
    quantity: Decimal
    unit_price: Decimal
    discount_amount: Decimal
    tax_rate: Decimal
    gross_amount: Decimal
    base_value: Decimal
    tax_amount: Decimal
    total_amount: Decimal


@dataclass
class InvoiceCalculationResult:
    items: list[ComputedLineItem] = field(default_factory=list)
    standard_salary_total: Decimal = ZERO
    consultancy_calculated_fee: Decimal = ZERO
    subtotal: Decimal = ZERO
    item_discount_total: Decimal = ZERO
    invoice_discount_amount: Decimal = ZERO
    total_discount: Decimal = ZERO
    taxable_value: Decimal = ZERO
    cgst_amount: Decimal = ZERO
    sgst_amount: Decimal = ZERO
    igst_amount: Decimal = ZERO
    total_tax: Decimal = ZERO
    other_charges: Decimal = ZERO
    round_off: Decimal = ZERO
    grand_total: Decimal = ZERO
    amount_paid: Decimal = ZERO
    balance_due: Decimal = ZERO
    amount_in_words: str = "Rupees Zero Only."


def calculate_consultancy_fee(
    *,
    enabled: bool,
    method: str,
    standard_salary_total: Decimal | str | int = ZERO,
    fee_value: Decimal | str | int = ZERO,
    percentage: Decimal | str | int = ZERO,
    applicable_days: int | None = None,
    billing_period_days: int = 30,
    other_charges: Decimal | str | int = ZERO,
) -> Decimal:
    """Calculate the optional consultancy/recruitment fee using Decimal arithmetic."""
    if not enabled:
        return ZERO

    salary = to_decimal(standard_salary_total)
    fee_val = to_decimal(fee_value)
    pct = to_decimal(percentage)
    extra = to_decimal(other_charges)
    period = max(int(billing_period_days or 30), 1)
    days = int(applicable_days) if applicable_days is not None else period

    method_upper = (method or "FIXED").upper()
    if method_upper == "PERCENTAGE":
        base = q2((salary * pct) / HUNDRED)
    elif method_upper == "PER_DAY":
        # If fee_value provided use it as total period base; else fall back to salary total
        period_base = fee_val if fee_val > ZERO else salary
        base = q2((period_base * Decimal(days)) / Decimal(period))
    else:  # FIXED or CUSTOM
        base = fee_val

    return q2(base + extra)


def calculate_invoice_totals(
    *,
    raw_items: Iterable[dict],
    tax_treatment: str = "EXEMPT",
    supply_type: str = "INTRA_STATE",
    invoice_discount_type: str = "FIXED",
    invoice_discount_value: Decimal | str | int = ZERO,
    other_charges: Decimal | str | int = ZERO,
    apply_round_off: bool = True,
    currency: str = "INR",
    amount_paid: Decimal | str | int = ZERO,
    consultancy_enabled: bool = False,
    consultancy_method: str = "FIXED",
    standard_salary_total: Decimal | str | int = ZERO,
    consultancy_fee_value: Decimal | str | int = ZERO,
    consultancy_percentage: Decimal | str | int = ZERO,
    consultancy_applicable_days: int | None = None,
    consultancy_billing_period_days: int = 30,
    consultancy_other_charges: Decimal | str | int = ZERO,
    consultancy_include_in_total: bool = False,
) -> InvoiceCalculationResult:
    """
    Pure, deterministic, Decimal-safe invoice calculation engine.

    Supports:
    - GST-exclusive pricing (tax added on top of net base value)
    - GST-inclusive pricing (tax extracted from net base value; never double-counted)
    - Tax-exempt / Zero-rated invoices (tax forced to 0.00)
    - Intra-state (CGST + SGST split evenly, preserving exact sum) vs Inter-state (IGST)
    - Item-level discounts and invoice-level discount (FIXED or PERCENT)
    - Optional consultancy fee (only added to grand total when consultancy_include_in_total=True)
    - Consistent rounding with explicit round_off adjustment
    """
    treatment = (tax_treatment or "EXEMPT").upper()
    supply = (supply_type or "INTRA_STATE").upper()
    is_taxable = treatment in ("EXCLUSIVE", "INCLUSIVE")

    computed_items: list[ComputedLineItem] = []
    subtotal = ZERO
    item_discount_total = ZERO
    derived_salary_sum = ZERO

    # Pre-pass: compute line gross, item discount, and derived salary sum
    prepared_rows: list[dict] = []
    for idx, raw in enumerate(raw_items, start=1):
        qty = to_decimal(raw.get("quantity"), Decimal("1.00"))
        if qty <= ZERO:
            qty = Decimal("1.00")
        unit_price = max(to_decimal(raw.get("unit_price"), ZERO), ZERO)
        discount = max(to_decimal(raw.get("discount_amount"), ZERO), ZERO)
        tax_rate = max(to_decimal(raw.get("tax_rate"), ZERO), ZERO) if is_taxable else ZERO

        sal_raw = raw.get("standard_salary")
        if sal_raw not in (None, ""):
            derived_salary_sum += max(to_decimal(sal_raw, ZERO), ZERO)

        gross = q2(qty * unit_price)
        if discount > gross:
            discount = gross
        net_after_item_discount = q2(gross - discount)

        subtotal += gross
        item_discount_total += discount
        prepared_rows.append(
            {
                "sort_order": int(raw.get("sort_order") or idx),
                "qty": qty,
                "unit_price": unit_price,
                "discount": discount,
                "tax_rate": tax_rate,
                "gross": gross,
                "net": net_after_item_discount,
            }
        )

    subtotal = q2(subtotal)
    item_discount_total = q2(item_discount_total)
    net_items_total = q2(subtotal - item_discount_total)

    # Consultancy section calculation
    salary_total = to_decimal(standard_salary_total)
    if consultancy_enabled and salary_total == ZERO and derived_salary_sum > ZERO:
        salary_total = q2(derived_salary_sum)

    consultancy_fee = calculate_consultancy_fee(
        enabled=consultancy_enabled,
        method=consultancy_method,
        standard_salary_total=salary_total,
        fee_value=consultancy_fee_value,
        percentage=consultancy_percentage,
        applicable_days=consultancy_applicable_days,
        billing_period_days=consultancy_billing_period_days,
        other_charges=consultancy_other_charges,
    )

    # Only include consultancy fee in invoice base if explicitly requested (anti double-counting)
    extra_consultancy = consultancy_fee if (consultancy_enabled and consultancy_include_in_total) else ZERO

    # Invoice-level discount
    inv_disc_val = max(to_decimal(invoice_discount_value, ZERO), ZERO)
    discount_base = q2(net_items_total + extra_consultancy)
    if (invoice_discount_type or "FIXED").upper() == "PERCENT":
        pct = min(inv_disc_val, HUNDRED)
        invoice_discount_amount = q2((discount_base * pct) / HUNDRED)
    else:
        invoice_discount_amount = min(inv_disc_val, discount_base)

    # Distribute invoice-level discount proportionally across taxable items for accurate tax
    remaining_inv_disc = invoice_discount_amount
    taxable_value_total = ZERO
    total_tax = ZERO

    for i, row in enumerate(prepared_rows):
        if net_items_total > ZERO and invoice_discount_amount > ZERO:
            if i == len(prepared_rows) - 1:
                allocated_disc = min(remaining_inv_disc, row["net"])
            else:
                share = (row["net"] / net_items_total) * invoice_discount_amount
                allocated_disc = min(q2(share), remaining_inv_disc, row["net"])
                remaining_inv_disc -= allocated_disc
        else:
            allocated_disc = ZERO

        effective_net = q2(row["net"] - allocated_disc)
        tax_rate = row["tax_rate"]

        if not is_taxable or tax_rate == ZERO:
            base_val = effective_net
            tax_amt = ZERO
            line_total = effective_net
        elif treatment == "INCLUSIVE":
            divisor = Decimal("1") + (tax_rate / HUNDRED)
            base_val = q2(effective_net / divisor)
            tax_amt = q2(effective_net - base_val)
            line_total = effective_net
        else:  # EXCLUSIVE
            base_val = effective_net
            tax_amt = q2((effective_net * tax_rate) / HUNDRED)
            line_total = q2(base_val + tax_amt)

        taxable_value_total += base_val
        total_tax += tax_amt

        # Store line item base/tax/total (for item-level display before invoice-level discount)
        if not is_taxable or tax_rate == ZERO:
            display_base = row["net"]
            display_tax = ZERO
            display_total = row["net"]
        elif treatment == "INCLUSIVE":
            divisor = Decimal("1") + (tax_rate / HUNDRED)
            display_base = q2(row["net"] / divisor)
            display_tax = q2(row["net"] - display_base)
            display_total = row["net"]
        else:
            display_base = row["net"]
            display_tax = q2((row["net"] * tax_rate) / HUNDRED)
            display_total = q2(display_base + display_tax)

        computed_items.append(
            ComputedLineItem(
                sort_order=row["sort_order"],
                quantity=row["qty"],
                unit_price=row["unit_price"],
                discount_amount=row["discount"],
                tax_rate=tax_rate,
                gross_amount=row["gross"],
                base_value=display_base,
                tax_amount=display_tax,
                total_amount=display_total,
            )
        )

    if extra_consultancy > ZERO:
        taxable_value_total = q2(taxable_value_total + extra_consultancy)

    taxable_value_total = q2(taxable_value_total)
    total_tax = q2(total_tax)

    if supply == "INTER_STATE":
        cgst = ZERO
        sgst = ZERO
        igst = total_tax
    else:
        cgst = q2(total_tax / Decimal("2"))
        sgst = q2(total_tax - cgst)  # guarantees cgst + sgst == total_tax
        igst = ZERO

    other_chg = max(to_decimal(other_charges, ZERO), ZERO)
    pre_round_total = q2(taxable_value_total + total_tax + other_chg)

    if apply_round_off:
        rounded_total = pre_round_total.quantize(Decimal("1"), rounding=ROUND_HALF_UP).quantize(TWO_PLACES)
        round_off = q2(rounded_total - pre_round_total)
        grand_total = rounded_total
    else:
        round_off = ZERO
        grand_total = pre_round_total

    paid = max(to_decimal(amount_paid, ZERO), ZERO)
    balance = q2(max(grand_total - paid, ZERO))
    total_discount = q2(item_discount_total + invoice_discount_amount)

    return InvoiceCalculationResult(
        items=computed_items,
        standard_salary_total=q2(salary_total),
        consultancy_calculated_fee=q2(consultancy_fee),
        subtotal=subtotal,
        item_discount_total=item_discount_total,
        invoice_discount_amount=invoice_discount_amount,
        total_discount=total_discount,
        taxable_value=taxable_value_total,
        cgst_amount=cgst,
        sgst_amount=sgst,
        igst_amount=igst,
        total_tax=total_tax,
        other_charges=other_chg,
        round_off=round_off,
        grand_total=grand_total,
        amount_paid=paid,
        balance_due=balance,
        amount_in_words=amount_to_indian_words(grand_total, currency=currency),
    )


def current_financial_year(dt=None) -> str:
    """Return Indian FY string e.g. '2026-27' for April 2026 - March 2027."""
    from django.utils import timezone

    d = dt or timezone.localdate()
    start_year = d.year if d.month >= 4 else d.year - 1
    end_suffix = str(start_year + 1)[-2:]
    return f"{start_year}-{end_suffix}"


def format_indian_currency(value: Decimal | str | int) -> str:
    """Format a Decimal in Indian comma grouping: 1,23,456.78."""
    val = to_decimal(value, ZERO)
    neg = val < ZERO
    val = abs(val)
    rupees = int(val)
    paise = f"{val:.2f}".split(".")[1]

    s = str(rupees)
    if len(s) > 3:
        last3 = s[-3:]
        rest = s[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        formatted_int = ",".join(groups) + "," + last3
    else:
        formatted_int = s

    return f"{'-' if neg else ''}{formatted_int}.{paise}"
