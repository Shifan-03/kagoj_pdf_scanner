import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../constants/app_constants.dart';
import '../theme/app_tokens.dart';

/// Skeleton shimmer loader that automatically degrades to a static placeholder
/// when Lite Mode or system Reduce Motion is enabled.
class ShimmerBox extends StatelessWidget {
  const ShimmerBox({
    super.key,
    required this.width,
    required this.height,
    this.borderRadius = AppRadius.md,
    this.liteMode = false,
  });

  final double width;
  final double height;
  final double borderRadius;
  final bool liteMode;

  @override
  Widget build(BuildContext context) {
    final tokens = AppTokens.of(context);
    final disableMotion =
        liteMode || MediaQuery.disableAnimationsOf(context);

    final box = Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: tokens.shimmerBase,
        borderRadius: BorderRadius.circular(borderRadius),
      ),
    );

    if (disableMotion) return box;

    return box
        .animate(onPlay: (controller) => controller.repeat())
        .shimmer(
          duration: const Duration(milliseconds: 1100),
          color: tokens.shimmerHighlight,
        );
  }
}
