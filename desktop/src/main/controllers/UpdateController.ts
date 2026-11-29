import type { UpdateStatus } from "../../shared/types";
import type { UpdateService } from "../domain/services/UpdateService";

export class UpdateController {
  constructor(private readonly service: UpdateService) {}

  status(): UpdateStatus {
    return this.service.getStatus();
  }

  check(): Promise<UpdateStatus> {
    return this.service.check();
  }

  download(): Promise<UpdateStatus> {
    return this.service.download();
  }

  install(): void {
    this.service.install();
  }
}
