import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_symbols_icons/symbols.dart';
import 'package:pdfx/pdfx.dart';
import 'package:printing/printing.dart';

import '../../core/models/pdf_document_record.dart';
import '../../services/providers.dart';

class PdfViewerScreen extends ConsumerStatefulWidget {
  const PdfViewerScreen({super.key, required this.document});

  final PdfDocumentRecord document;

  @override
  ConsumerState<PdfViewerScreen> createState() => _PdfViewerScreenState();
}

class _PdfViewerScreenState extends ConsumerState<PdfViewerScreen> {
  PdfControllerPinch? _controller;
  String? _passwordError;
  bool _needsPassword = false;
  final TextEditingController _pwController = TextEditingController();

  @override
  void initState() {
    super.initState();
    if (widget.document.isLocked) {
      _needsPassword = true;
    } else {
      _openDocument();
    }
  }

  Future<void> _openDocument({String? password}) async {
    try {
      final docFuture = PdfDocument.openFile(
        widget.document.filePath,
        password: password,
      );
      await docFuture;
      if (!mounted) return;
      setState(() {
        _needsPassword = false;
        _passwordError = null;
        _controller = PdfControllerPinch(document: docFuture);
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _needsPassword = true;
        _passwordError = 'Incorrect password or unreadable PDF.';
      });
    }
  }

  @override
  void dispose() {
    _controller?.dispose();
    _pwController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.document.title),
        actions: [
          IconButton(
            tooltip: 'Print PDF',
            onPressed: () async {
              final bytes = await File(widget.document.filePath).readAsBytes();
              await Printing.layoutPdf(onLayout: (_) => bytes);
            },
            icon: const Icon(Symbols.print_rounded),
          ),
          IconButton(
            tooltip: 'Share PDF',
            onPressed: () => ref.read(shareServiceProvider).sharePdf(
                  filePath: widget.document.filePath,
                  title: widget.document.title,
                ),
            icon: const Icon(Symbols.share_rounded),
          ),
        ],
      ),
      body: _needsPassword
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Symbols.lock_rounded, size: 48),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _pwController,
                      obscureText: true,
                      decoration: InputDecoration(
                        labelText: 'PDF Password',
                        errorText: _passwordError,
                      ),
                    ),
                    const SizedBox(height: 12),
                    FilledButton(
                      onPressed: () => _openDocument(password: _pwController.text),
                      child: const Text('Unlock & Open'),
                    ),
                  ],
                ),
              ),
            )
          : _controller == null
              ? const Center(child: CircularProgressIndicator())
              : PdfViewPinch(controller: _controller!),
    );
  }
}
