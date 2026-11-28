import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { gatewayRef, jumlah, metodePay, customerName, customerEmail } = body;

    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    if (!serverKey || serverKey.includes('GANTI_DENGAN')) {
      console.error(
        '[midtrans/token] Konfigurasi MIDTRANS_SERVER_KEY belum tersedia di environment server.'
      );
      return NextResponse.json(
        {
          message:
            'Layanan pembayaran online sedang tidak tersedia sementara. Silakan hubungi admin atau coba beberapa saat lagi.',
        },
        { status: 503 }
      );
    }

    const authString = Buffer.from(`${serverKey}:`).toString('base64');
    const uniqueMidtransOrderId = `${gatewayRef}-${Date.now().toString().slice(-4)}`;

    // Jika metodePay QRIS, batasi ke kanal QRIS/GoPay/ShopeePay agar Snap langsung menampilkan QR Code
    // Jika metodePay TRANSFER, tampilkan daftar Bank Virtual Account
    const enabledPayments =
      metodePay === 'TRANSFER'
        ? ['bca_va', 'bni_va', 'bri_va', 'echannel', 'permata_va', 'other_va']
        : ['other_qris', 'gopay', 'shopeepay'];

    const payload = {
      transaction_details: {
        order_id: uniqueMidtransOrderId,
        gross_amount: Math.round(Number(jumlah) || 10000),
      },
      enabled_payments: enabledPayments,
      customer_details: {
        first_name: customerName || 'Pelanggan Lezzat',
        email: customerEmail || 'customer@lezzat.id',
      },
    };

    const response = await fetch(
      'https://app.sandbox.midtrans.com/snap/v1/transactions',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Basic ${authString}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      }
    );

    const rawBody = await response.text();
    let data: {
      token?: string;
      redirect_url?: string;
      error_messages?: string[];
    } = {};
    try {
      data = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      data = {};
    }

    if (!response.ok || !data.token) {
      console.error(
        '[midtrans/token] Gagal membuat transaksi pembayaran:',
        response.status,
        data?.error_messages ?? rawBody.slice(0, 200)
      );
      return NextResponse.json(
        {
          message:
            'Gagal memulai sesi pembayaran online. Silakan coba lagi beberapa saat.',
        },
        { status: response.status >= 400 ? response.status : 502 }
      );
    }

    return NextResponse.json({
      token: data.token,
      redirect_url: data.redirect_url,
      midtransOrderId: uniqueMidtransOrderId,
    });
  } catch (error) {
    console.error('[midtrans/token] Error tak terduga:', error);
    return NextResponse.json(
      {
        message:
          'Terjadi kendala saat menyiapkan pembayaran online. Silakan coba lagi beberapa saat.',
      },
      { status: 500 }
    );
  }
}
