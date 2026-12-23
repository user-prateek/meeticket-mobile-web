// Native WebView integration for Forest Safari / Deccanwood.
// Authenticate in the native app first, then open the generated URL.
//
// Production mobile-web host currently used by /journey:
//   https://mmtsjp.iamgds.com/deccanwood-view
// Local:
//   http://localhost:5173/deccanwood-view
//
// Do not log the URL: it contains deccanAuth.

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

class DeccanwoodBookingResult {
  const DeccanwoodBookingResult({
    required this.status,
    this.orderId,
    this.bookingId,
    this.paymentStatus,
  });

  final String status;
  final String? orderId;
  final String? bookingId;
  final String? paymentStatus;
}

class DeccanwoodWebViewPage extends StatefulWidget {
  const DeccanwoodWebViewPage({
    super.key,
    required this.entryUrl,
  });

  /// Fully generated URL from the native login/registration flow.
  final String entryUrl;

  @override
  State<DeccanwoodWebViewPage> createState() => _DeccanwoodWebViewPageState();
}

class _DeccanwoodWebViewPageState extends State<DeccanwoodWebViewPage> {
  late final WebViewController _controller;
  DeccanwoodBookingResult? _lastResult;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel(
        'MeeTicketBridge',
        onMessageReceived: _onNativeMessage,
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (request) {
            final uri = Uri.tryParse(request.url);
            if (uri != null && uri.path == '/gotohome') {
              _closeWebView();
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          },
        ),
      )
      ..loadRequest(Uri.parse(widget.entryUrl));
  }

  void _onNativeMessage(JavaScriptMessage message) {
    Map<String, dynamic> data;
    try {
      data = jsonDecode(message.message) as Map<String, dynamic>;
    } catch (_) {
      return;
    }

    final type = data['type']?.toString() ?? '';
    if (type == 'BOOKING_RESULT') {
      _lastResult = DeccanwoodBookingResult(
        status: data['status']?.toString() ?? '',
        orderId: data['orderId']?.toString(),
        bookingId: data['bookingId']?.toString(),
        paymentStatus: data['paymentStatus']?.toString(),
      );
      return;
    }
    if (type == 'SESSION_EXPIRED') {
      _closeWebView();
      return;
    }
    if (type == 'CLOSE') {
      _closeWebView();
    }
  }

  void _closeWebView() {
    if (!mounted) return;
    Navigator.of(context).pop(_lastResult);
  }

  Future<void> _onBack() async {
    if (await _controller.canGoBack()) {
      await _controller.goBack();
      return;
    }
    _closeWebView();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _onBack();
      },
      child: Scaffold(
        body: SafeArea(
          child: WebViewWidget(controller: _controller),
        ),
      ),
    );
  }
}
