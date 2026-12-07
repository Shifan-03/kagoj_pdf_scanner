import 'dart:io';
import 'dart:typed_data';

import 'package:crop_your_image/crop_your_image.dart';
import 'package:flutter/material.dart';

import '../../core/constants/app_constants.dart';

class CropScreen extends StatefulWidget {
  const CropScreen({super.key, required this.imagePath});

  final String imagePath;

  @override
  State<CropScreen> createState() => _CropScreenState();
}

class _CropScreenState extends State<CropScreen> {
  final CropController _controller = CropController();
  Uint8List? _bytes;
  bool _cropping = false;

  @override
  void initState() {
    super.initState();
    File(widget.imagePath).readAsBytes().then((value) {
      if (mounted) setState(() => _bytes = value);
    });
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Re-crop page'),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: AppSpacing.sm),
            child: FilledButton(
              onPressed: _bytes == null || _cropping
                  ? null
                  : () {
                      setState(() => _cropping = true);
                      _controller.crop();
                    },
              child: Text(_cropping ? 'Applying...' : 'Done'),
            ),
          ),
        ],
      ),
      body: _bytes == null
          ? const Center(child: CircularProgressIndicator())
          : Crop(
              image: _bytes!,
              controller: _controller,
              baseColor: scheme.surface,
              maskColor: Colors.black54,
              onCropped: (result) async {
                switch (result) {
                  case CropSuccess(:final croppedImage):
                    final outFile = File('${widget.imagePath}_crop.jpg');
                    await outFile.writeAsBytes(croppedImage, flush: true);
                    if (context.mounted) Navigator.of(context).pop(outFile.path);
                  case CropFailure(:final cause):
                    if (context.mounted) {
                      setState(() => _cropping = false);
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text('Crop failed: $cause')),
                      );
                    }
                }
              },
            ),
    );
  }
}
