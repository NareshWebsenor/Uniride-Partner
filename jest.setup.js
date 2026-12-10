jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest'),
);
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  keepLocalCopy: jest.fn(async ({ files }) => files.map(file => ({ status: 'success', sourceUri: file.uri, localUri: 'file:///cache/' + file.fileName }))),
  types: { images: 'image/*', pdf: 'application/pdf' },
  errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' },
  isErrorWithCode: error => typeof error?.code === 'string',
}));
jest.mock('react-native-modal-datetime-picker', () => {
  const React = require('react');
  const { View } = require('react-native');
  return function MockDateTimePicker(props) {
    return React.createElement(View, props);
  };
});
jest.mock('@/utils/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));
require('react-native-gesture-handler/jestSetup');
jest.mock('@/utils/fontIcon.utils', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Icon = props => React.createElement(View, props);
  return {
    Ionicons: Icon,
    Feather: Icon,
    AntDesign: Icon,
    Entypo: Icon,
    Fontisto: Icon,
    MaterialIcons: Icon,
    MaterialDesignIcons: Icon,
  };
});
jest.mock('react-native-linear-gradient', () => {
  const { View } = require('react-native');
  return View;
});
jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MapView = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({
      fitToCoordinates: jest.fn(), animateToRegion: jest.fn(),
    }));
    return React.createElement(View, props);
  });
  return { __esModule: true, default: MapView, Marker: View, Polyline: View, PROVIDER_GOOGLE: 'google' };
});

jest.mock('react-native-image-crop-picker', () => ({
  openCamera: jest.fn(),
  openPicker: jest.fn(),
}));

jest.mock('react-native-reanimated-skeleton', () => {
  const React = require('react');
  const { View } = require('react-native');
  function renderBones(nodes, prefix, boneColor) {
    return nodes.map((node, index) => {
      const { children: childNodes, ...style } = node;
      const key = `${prefix}-${index}`;
      if (childNodes && childNodes.length) {
        return React.createElement(View, { key, style }, renderBones(childNodes, key, boneColor));
      }
      return React.createElement(View, {
        key,
        testID: 'skeleton-bone',
        style: [{ backgroundColor: boneColor }, style],
      });
    });
  }
  return function MockSkeleton({ isLoading, layout = [], containerStyle, boneColor, children }) {
    return React.createElement(
      View,
      { style: containerStyle },
      isLoading ? renderBones(layout, 'bone', boneColor) : children,
    );
  };
});
