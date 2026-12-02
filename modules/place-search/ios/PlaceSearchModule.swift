import ContactsUI
import ExpoModulesCore
import MapKit
import UIKit

public final class PlaceSearchModule: Module {
  private let addressSearch = AddressSearch()

  public func definition() -> ModuleDefinition {
    Name("PlaceSearch")

    AsyncFunction("suggest") { (query: String, latitude: Double, longitude: Double, promise: Promise) in
      self.addressSearch.suggest(query, latitude: latitude, longitude: longitude, promise: promise)
    }.runOnQueue(.main)

    AsyncFunction("resolve") { (id: String, promise: Promise) in
      self.addressSearch.resolve(id, promise: promise)
    }.runOnQueue(.main)

    AsyncFunction("pickContactAddress") { (promise: Promise) in
      guard let presenter = self.appContext?.utilities?.currentViewController() else {
        promise.reject("ERR_CONTACT_PICKER", "Could not open Contacts.")
        return
      }
      self.addressSearch.pickContactAddress(from: presenter, promise: promise)
    }.runOnQueue(.main)
  }
}

private final class AddressSearch: NSObject, MKLocalSearchCompleterDelegate, CNContactPickerDelegate {
  private var completer: MKLocalSearchCompleter?
  private var suggestionPromise: Promise?
  private var completions: [String: MKLocalSearchCompletion] = [:]
  private var contactPromise: Promise?

  func suggest(_ query: String, latitude: Double, longitude: Double, promise: Promise) {
    completer?.cancel()
    suggestionPromise?.resolve([])
    suggestionPromise = promise
    let completer = MKLocalSearchCompleter()
    completer.region = MKCoordinateRegion(
      center: CLLocationCoordinate2D(latitude: latitude, longitude: longitude),
      latitudinalMeters: 60000, longitudinalMeters: 60000
    )
    completer.resultTypes = [.address, .pointOfInterest]
    completer.delegate = self
    self.completer = completer
    completer.queryFragment = query
  }

  func completerDidUpdateResults(_ completer: MKLocalSearchCompleter) {
    guard completer === self.completer, let promise = suggestionPromise else { return }
    completions.removeAll()
    let suggestions = completer.results.prefix(5).map { completion in
      let id = UUID().uuidString
      completions[id] = completion
      return ["id": id, "title": completion.title, "subtitle": completion.subtitle]
    }
    suggestionPromise = nil
    promise.resolve(suggestions)
  }

  func completer(_ completer: MKLocalSearchCompleter, didFailWithError error: Error) {
    guard completer === self.completer else { return }
    suggestionPromise?.reject("ERR_ADDRESS_SUGGESTIONS", error.localizedDescription)
    suggestionPromise = nil
  }

  func resolve(_ id: String, promise: Promise) {
    guard let completion = completions[id] else {
      promise.resolve(nil)
      return
    }
    let search = MKLocalSearch(request: MKLocalSearch.Request(completion: completion))
    search.start { response, error in
      if let error {
        promise.reject("ERR_ADDRESS_SEARCH", error.localizedDescription)
      } else if let point = response?.mapItems.first?.placemark.coordinate {
        promise.resolve(["latitude": point.latitude, "longitude": point.longitude])
      } else {
        promise.resolve(nil)
      }
    }
  }

  func pickContactAddress(from presenter: UIViewController, promise: Promise) {
    guard contactPromise == nil else {
      promise.resolve(nil)
      return
    }
    contactPromise = promise
    let picker = CNContactPickerViewController()
    picker.delegate = self
    picker.displayedPropertyKeys = [CNContactPostalAddressesKey]
    picker.predicateForEnablingContact = NSPredicate(format: "postalAddresses.@count > 0")
    picker.predicateForSelectionOfProperty = NSPredicate(format: "key == %@", CNContactPostalAddressesKey)
    presenter.present(picker, animated: true)
  }

  func contactPicker(_ picker: CNContactPickerViewController, didSelect contactProperty: CNContactProperty) {
    let address = (contactProperty.value as? CNPostalAddress).map {
      CNPostalAddressFormatter.string(from: $0, style: .mailingAddress)
        .components(separatedBy: .newlines).joined(separator: ", ")
    }
    contactPromise?.resolve(address)
    contactPromise = nil
  }

  func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
    contactPromise?.resolve(nil)
    contactPromise = nil
  }
}
