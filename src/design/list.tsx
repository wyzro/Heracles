import {
  createContext,
  memo,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  Text,
  View,
  type FlatListProps,
  type LayoutChangeEvent,
  type ListRenderItemInfo,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

import { haptic, useReducedMotion } from "@/design/motion";
import { colors, fonts, groupHeader as groupHeaderStyle, radius } from "@/design/theme";
import { useThemeScheme } from "@/lib/theme";

export type GroupPosition = "first" | "middle" | "last" | "single" | null;

export interface ScaffoldScroll {
  onScroll?: unknown;
  refreshControl?: ReactElement;
  paddingTop: number;
  paddingBottom: number;
  scrollIndicatorTop: number;
  onEndReached?: () => void;
}

export const ScaffoldScrollContext = createContext<ScaffoldScroll | null>(null);

export interface InfiniteQueryLike {
  hasNextPage?: boolean;
  isFetchingNextPage: boolean;
  isError: boolean;
  error: unknown;
  fetchNextPage: () => unknown;
}

export function loadNextPage(query: InfiniteQueryLike): void {
  if (query.hasNextPage && !query.isFetchingNextPage && !query.isError) {
    void query.fetchNextPage();
  }
}

export interface PaginationFooterProps {
  loading?: boolean;
  hasNextPage?: boolean;
  error?: unknown;
  onRetry?: () => void;
  endLabel?: string;
}

export function paginationProps(
  query: InfiniteQueryLike,
  endLabel?: string,
): PaginationFooterProps {
  return {
    loading: query.isFetchingNextPage,
    hasNextPage: Boolean(query.hasNextPage),
    error: query.isError ? query.error : null,
    onRetry: () => void query.fetchNextPage(),
    endLabel,
  };
}

export const PaginationFooter = memo(function PaginationFooter({
  loading = false,
  error,
  onRetry,
}: PaginationFooterProps) {
  useThemeScheme();
  const reduced = useReducedMotion();
  const content = (
    <View
      accessibilityRole={loading ? "progressbar" : undefined}
      accessibilityLabel={loading ? "Loading more" : undefined}
      style={{
        minHeight: 72,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 20,
      }}
    >
      {loading ? <ActivityIndicator color={colors.accent} /> : error ? (
        <>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.muted, textAlign: "center" }}>
            Could not load more.
          </Text>
          {onRetry ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading more"
              onPress={onRetry}
              style={({ pressed }) => ({
                minHeight: 44,
                paddingHorizontal: 16,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.55 : 1,
              })}
            >
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.text }}>
                Retry
              </Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </View>
  );
  if (reduced || !loading) return content;
  return <Animated.View entering={FadeIn.duration(220)}>{content}</Animated.View>;
});

export interface VirtualListProps<T> {
  data: readonly T[];
  renderItem: (info: { item: T; index: number }) => ReactNode;
  keyExtractor: (item: T, index: number) => string;
  header?: ReactNode;
  footer?: ReactNode;
  empty?: ReactNode;
  grouped?: boolean;
  groupHeader?: string;
  groupFooter?: ReactNode;
  groupMarginTop?: number;
  separatorInset?: number | ((item: T) => number);
  groupPosition?: (item: T, index?: number) => GroupPosition;
  itemHeight?: number;
  extraData?: unknown;
  onEndReached?: () => void;
  pagination?: PaginationFooterProps;
  refreshing?: boolean;
  onRefresh?: () => void;
  progressViewOffset?: number;
  accessibilityLabel?: string;
}

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList);

const EMPTY_DATA: readonly never[] = [];

export function VirtualList<T>({
  data,
  renderItem,
  keyExtractor,
  header,
  footer,
  empty,
  grouped = true,
  groupHeader,
  groupFooter,
  groupMarginTop = 22,
  separatorInset = 16,
  groupPosition,
  itemHeight,
  extraData,
  onEndReached,
  pagination,
  refreshing = false,
  onRefresh,
  progressViewOffset = 0,
  accessibilityLabel,
}: VirtualListProps<T>) {
  const scheme = useThemeScheme();
  const reducedMotion = useReducedMotion();
  const mountedAt = useRef(Date.now());
  const scaffold = useContext(ScaffoldScrollContext);
  const [headerHeight, setHeaderHeight] = useState(0);
  const paddingTop = scaffold?.paddingTop ?? 16;
  const paddingBottom = scaffold?.paddingBottom ?? 48;
  const total = data.length;
  const hasRows = total > 0;

  const scaffoldOnEndReached = scaffold?.onEndReached;
  const latest = useRef({
    keyExtractor, onEndReached, groupPosition, separatorInset, scaffoldOnEndReached,
  });
  latest.current = {
    keyExtractor, onEndReached, groupPosition, separatorInset, scaffoldOnEndReached,
  };
  const stableKeyExtractor = useCallback(
    (item: T, index: number) => latest.current.keyExtractor(item, index),
    [],
  );
  const stableOnEndReached = useCallback(() => {
    const handler = latest.current.onEndReached ?? latest.current.scaffoldOnEndReached;
    handler?.();
  }, []);

  const positionOf = useCallback(
    (item: T, index?: number): GroupPosition => {
      if (!grouped) return null;
      const custom = latest.current.groupPosition;
      if (custom) return custom(item, index);
      if (index === undefined) return "middle";
      if (total <= 1) return "single";
      if (index === 0) return "first";
      if (index === total - 1) return "last";
      return "middle";
    },
    [grouped, total],
  );

  const insetOf = useCallback((item: T) => {
    const inset = latest.current.separatorInset;
    return typeof inset === "function" ? inset(item) : inset;
  }, []);

  const renderCell = useCallback(
    ({ item, index }: ListRenderItemInfo<T>) => {
      const content = renderItem({ item, index });
      const position = positionOf(item, index);
      const entering =
        !reducedMotion && index < 8 && Date.now() - mountedAt.current < 900
          ? FadeInDown.delay(index * 45).springify().damping(26).stiffness(220)
          : undefined;
      if (!position) {
        return entering ? (
          <Animated.View entering={entering}>{content}</Animated.View>
        ) : (
          <>{content}</>
        );
      }
      const first = position === "first" || position === "single";
      const last = position === "last" || position === "single";
      const cell = (
        <View
          style={{
            marginHorizontal: 16,
            backgroundColor: colors.panel,
            borderTopLeftRadius: first ? radius.group : 0,
            borderTopRightRadius: first ? radius.group : 0,
            borderBottomLeftRadius: last ? radius.group : 0,
            borderBottomRightRadius: last ? radius.group : 0,
            overflow: first || last ? "hidden" : "visible",
          }}
        >
          {content}
        </View>
      );
      return entering ? (
        <Animated.View entering={entering}>{cell}</Animated.View>
      ) : (
        cell
      );
    },
    [positionOf, reducedMotion, renderItem],
  );

  const renderSeparator = useCallback(
    ({ leadingItem }: { leadingItem: T }) => {
      const position = positionOf(leadingItem);
      if (position !== "first" && position !== "middle") return null;
      void insetOf;
      return (
        <View
          style={{ marginHorizontal: 16, backgroundColor: colors.panel, height: 1 }}
        />
      );
    },
    [insetOf, positionOf],
  );

  const handleHeaderLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    setHeaderHeight((current) => (Math.abs(current - height) > 1 ? height : current));
  }, []);

  const listHeader = useMemo(
    () => (
      <View onLayout={itemHeight ? handleHeaderLayout : undefined}>
        {header}
        {grouped && hasRows && groupHeader ? (
          <Text
            style={[
              groupHeaderStyle,
              { marginHorizontal: 20, marginTop: groupMarginTop, marginBottom: 8 },
            ]}
          >
            {groupHeader}
          </Text>
        ) : null}
        {grouped && hasRows && !groupHeader ? (
          <View style={{ height: groupMarginTop }} />
        ) : null}
      </View>
    ),
    [groupHeader, groupMarginTop, grouped, handleHeaderLayout, header, itemHeight, hasRows],
  );

  const paginationRetry = useRef(pagination?.onRetry);
  paginationRetry.current = pagination?.onRetry;
  const stableRetry = useCallback(() => paginationRetry.current?.(), []);
  const paginationLoading = pagination?.loading ?? false;
  const paginationHasNext = pagination?.hasNextPage;
  const paginationError = pagination?.error;
  const paginationEndLabel = pagination?.endLabel;
  const hasPagination = pagination !== undefined;

  const listFooter = useMemo(
    () => (
      <View>
        {grouped && hasRows && groupFooter ? (
          <View style={{ marginHorizontal: 20, marginTop: 8 }}>{groupFooter}</View>
        ) : null}
        {hasPagination && hasRows ? (
          <PaginationFooter
            loading={paginationLoading}
            hasNextPage={paginationHasNext}
            error={paginationError}
            onRetry={stableRetry}
            endLabel={paginationEndLabel}
          />
        ) : null}
        {footer}
      </View>
    ),
    [
      footer, groupFooter, grouped, hasPagination, hasRows, paginationEndLabel,
      paginationError, paginationHasNext, paginationLoading, stableRetry,
    ],
  );

  const getItemLayout = useMemo(() => {
    if (!itemHeight) return undefined;
    const cellLength = itemHeight + (grouped ? 1 : 0);
    const offsetBase = paddingTop + headerHeight;
    return (_data: ArrayLike<T> | null | undefined, index: number) => ({
      length: cellLength,
      offset: offsetBase + cellLength * index,
      index,
    });
  }, [grouped, headerHeight, itemHeight, paddingTop]);

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const hasOnRefresh = onRefresh !== undefined;
  const ownRefreshControl = useMemo(
    () =>
      hasOnRefresh ? (
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            haptic();
            onRefreshRef.current?.();
          }}
          progressViewOffset={progressViewOffset}
          tintColor={colors.accent}
          colors={[colors.accent]}
          progressBackgroundColor={colors.raised}
        />
      ) : undefined,
    [hasOnRefresh, progressViewOffset, refreshing],
  );
  const refreshControl = scaffold?.refreshControl ?? ownRefreshControl;

  const extraDataRef = useRef<unknown>(extraData);
  if (
    Array.isArray(extraData) &&
    Array.isArray(extraDataRef.current) &&
    extraData.length === extraDataRef.current.length &&
    extraData.every((value, index) => value === (extraDataRef.current as unknown[])[index])
  ) {
  } else {
    extraDataRef.current = extraData;
  }
  const stableCallerExtraData = extraDataRef.current;
  const stableExtraData = useMemo(
    () => [stableCallerExtraData, total, scheme],
    [stableCallerExtraData, total, scheme],
  );
  const contentContainerStyle = useMemo(
    () => ({ paddingTop, paddingBottom }),
    [paddingBottom, paddingTop],
  );
  const scrollIndicatorInsets = useMemo(
    () => ({ top: scaffold?.scrollIndicatorTop ?? 0, bottom: paddingBottom }),
    [paddingBottom, scaffold?.scrollIndicatorTop],
  );

  const List = AnimatedFlatList as unknown as React.ComponentType<
    Omit<FlatListProps<T>, "onScroll"> & { onScroll?: unknown }
  >;

  return (
    <List
      accessibilityLabel={accessibilityLabel}
      data={hasRows ? (data as T[]) : (EMPTY_DATA as unknown as T[])}
      renderItem={renderCell}
      keyExtractor={stableKeyExtractor}
      extraData={stableExtraData}
      ListHeaderComponent={listHeader}
      ListFooterComponent={listFooter}
      ListEmptyComponent={empty ? <>{empty}</> : undefined}
      ItemSeparatorComponent={grouped ? renderSeparator : undefined}
      getItemLayout={getItemLayout}
      onEndReached={stableOnEndReached}
      onEndReachedThreshold={0.5}
      onScroll={scaffold?.onScroll}
      scrollEventThrottle={16}
      refreshControl={refreshControl}
      contentContainerStyle={contentContainerStyle}
      scrollIndicatorInsets={scrollIndicatorInsets}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      windowSize={7}
      maxToRenderPerBatch={8}
      initialNumToRender={10}
      updateCellsBatchingPeriod={50}
      removeClippedSubviews={Platform.OS === "android"}
      showsVerticalScrollIndicator={false}
    />
  );
}
