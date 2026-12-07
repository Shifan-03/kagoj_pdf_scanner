import 'package:flutter/material.dart';
import 'package:material_symbols_icons/symbols.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/constants/app_constants.dart';
import '../../core/theme/app_tokens.dart';

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key, required this.onFinished});

  final VoidCallback onFinished;

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final PageController _controller = PageController();
  int _index = 0;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _complete() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('kagoj_onboarding_done', true);
    if (mounted) widget.onFinished();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final tokens = AppTokens.of(context);
    final textTheme = Theme.of(context).textTheme;

    final slides = [
      (
        badge: '01 · FREE FOREVER',
        title: 'No ads. No login. No cap.',
        body: 'Built for students in Bangladesh. Scan lecture notes & assignments in seconds with zero paywalls.',
        color: tokens.scanAccent,
        icon: Symbols.auto_awesome_rounded,
      ),
      (
        badge: '02 · 100% ON-DEVICE',
        title: 'Everything stays on your phone.',
        body: 'Camera scans, PDF merge, compression & AES password locks run offline on your device.',
        color: tokens.accentMerge,
        icon: Symbols.verified_user_rounded,
      ),
      (
        badge: '03 · NOTES MODE',
        title: 'Crisp notes. Tiny PDFs.',
        body: 'High-contrast Notes mode & smart compression shrink 12 MB scans down for slow campus Wi-Fi.',
        color: tokens.accentCompress,
        icon: Symbols.document_scanner_rounded,
      ),
    ];

    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: Column(
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('kagoj', style: textTheme.headlineMedium),
                  TextButton(
                    onPressed: _complete,
                    child: const Text('Skip'),
                  ),
                ],
              ),
              Expanded(
                child: PageView.builder(
                  controller: _controller,
                  itemCount: slides.length,
                  onPageChanged: (i) => setState(() => _index = i),
                  itemBuilder: (context, i) {
                    final s = slides[i];
                    return Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: double.infinity,
                          height: 220,
                          decoration: BoxDecoration(
                            color: s.color,
                            borderRadius: BorderRadius.circular(AppRadius.xxl),
                            border: Border.all(color: scheme.outline, width: 2.5),
                          ),
                          child: Center(
                            child: Container(
                              width: 88,
                              height: 88,
                              decoration: BoxDecoration(
                                color: const Color(0xFF111111),
                                borderRadius: BorderRadius.circular(AppRadius.xl),
                              ),
                              child: Icon(s.icon, size: 46, color: s.color),
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xl),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.md,
                            vertical: AppSpacing.xs,
                          ),
                          decoration: BoxDecoration(
                            color: s.color,
                            borderRadius: BorderRadius.circular(AppRadius.pill),
                            border: Border.all(color: scheme.outline, width: 2),
                          ),
                          child: Text(
                            s.badge,
                            style: textTheme.labelSmall?.copyWith(
                              color: const Color(0xFF111111),
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),
                        Text(s.title, style: textTheme.displaySmall),
                        const SizedBox(height: AppSpacing.sm),
                        Text(s.body, style: textTheme.bodyLarge),
                      ],
                    );
                  },
                ),
              ),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: List.generate(slides.length, (i) {
                      final active = i == _index;
                      return AnimatedContainer(
                        duration: AppDurations.fast,
                        margin: const EdgeInsets.only(right: 6),
                        width: active ? 26 : 10,
                        height: 10,
                        decoration: BoxDecoration(
                          color: active ? tokens.accentLock : scheme.outlineVariant,
                          borderRadius: BorderRadius.circular(AppRadius.pill),
                        ),
                      );
                    }),
                  ),
                  FilledButton.icon(
                    onPressed: () {
                      if (_index < slides.length - 1) {
                        _controller.nextPage(
                          duration: AppDurations.normal,
                          curve: AppDurations.easeOut,
                        );
                      } else {
                        _complete();
                      }
                    },
                    icon: const Icon(Symbols.arrow_forward_rounded),
                    label: Text(_index < slides.length - 1 ? 'Next' : 'Start scanning'),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
