import { Request, Response } from 'express';
import { employeeService } from '../services/employee.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listEmployees = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['firstName', 'lastName', 'employeeCode', 'joiningDate', 'createdAt'],
    'createdAt'
  );
  const query = req.query as Record<string, string | undefined>;
  const result = await employeeService.listEmployees(pagination, {
    departmentId: query.departmentId,
    designation: query.designation,
    employmentStatus: query.employmentStatus,
    reportingManagerId: query.reportingManagerId,
    joiningDateFrom: query.joiningDateFrom,
    joiningDateTo: query.joiningDateTo,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Employees fetched'));
});

export const getEmployeeById = asyncHandler(async (req: Request, res: Response) => {
  const employee = await employeeService.getEmployeeById(req.params.id as string);
  res.status(200).json(ApiResponse.success(employee, 'Employee profile fetched'));
});

export const createEmployee = asyncHandler(async (req: Request, res: Response) => {
  const employee = await employeeService.createEmployee(
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(201).json(ApiResponse.success(employee, 'Employee created successfully'));
});

export const updateEmployee = asyncHandler(async (req: Request, res: Response) => {
  const employee = await employeeService.updateEmployee(
    req.params.id as string,
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(employee, 'Employee updated successfully'));
});

export const deactivateEmployee = asyncHandler(async (req: Request, res: Response) => {
  const employee = await employeeService.deactivateEmployee(
    req.params.id as string,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(employee, 'Employee deactivated'));
});

export const addEmployeeDocument = asyncHandler(async (req: Request, res: Response) => {
  const employee = await employeeService.addDocument(
    req.params.id as string,
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(employee, 'Document added to employee'));
});

export const removeEmployeeDocument = asyncHandler(
  async (req: Request, res: Response) => {
    const employee = await employeeService.removeDocument(
      req.params.id as string,
      req.params.docId as string,
      req.user!.userId,
      getMeta(req)
    );
    res.status(200).json(ApiResponse.success(employee, 'Document removed'));
  }
);
