#import <CoreLocation/CoreLocation.h>
#import <React/RCTEventEmitter.h>

@interface DriverLocation : RCTEventEmitter <CLLocationManagerDelegate>
@property(nonatomic, strong) CLLocationManager *manager;
@end

@implementation DriverLocation
RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup { return YES; }
- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }
- (NSArray<NSString *> *)supportedEvents { return @[@"DriverLocationFix"]; }

RCT_EXPORT_METHOD(start:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  if (!self.manager) {
    self.manager = [CLLocationManager new];
    self.manager.delegate = self;
    self.manager.desiredAccuracy = kCLLocationAccuracyBest;
    self.manager.activityType = CLActivityTypeAutomotiveNavigation;
    self.manager.allowsBackgroundLocationUpdates = YES;
    self.manager.showsBackgroundLocationIndicator = YES;
    self.manager.pausesLocationUpdatesAutomatically = NO;
  }
  if (self.manager.authorizationStatus == kCLAuthorizationStatusNotDetermined) {
    [self.manager requestWhenInUseAuthorization];
  } else {
    [self locationManagerDidChangeAuthorization:self.manager];
  }
  resolve(@YES);
}

- (void)locationManagerDidChangeAuthorization:(CLLocationManager *)manager
{
  if (manager != self.manager) return;
  CLAuthorizationStatus status = manager.authorizationStatus;
  if (status == kCLAuthorizationStatusAuthorizedWhenInUse ||
      status == kCLAuthorizationStatusAuthorizedAlways) {
    [manager startUpdatingLocation];
  } else {
    [manager stopUpdatingLocation];
  }
}

- (void)locationManager:(CLLocationManager *)manager didUpdateLocations:(NSArray<CLLocation *> *)locations
{
  CLLocation *fix = locations.lastObject;
  if (!fix || manager != self.manager || fix.horizontalAccuracy < 0) return;
  [self sendEventWithName:@"DriverLocationFix" body:@{
    @"latitude": @(fix.coordinate.latitude),
    @"longitude": @(fix.coordinate.longitude),
    @"timestamp": @(fix.timestamp.timeIntervalSince1970 * 1000),
    @"accuracy": @(fix.horizontalAccuracy)
  }];
}

RCT_EXPORT_METHOD(stop)
{
  [self.manager stopUpdatingLocation];
  self.manager.delegate = nil;
  self.manager = nil;
}

- (void)stopObserving { [self stop]; }
@end
